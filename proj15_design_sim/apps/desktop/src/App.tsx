import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Download, FolderOpen, Layers, PenTool, Save, Sparkles } from "lucide-react";
import { RobotTemplatesModal, SavedDrawingsModal } from "./components/LibraryDrawers";
import { Tab2DWorkspace } from "./components/Tab2DWorkspace";
import { Tab3DWorkspace } from "./components/Tab3DWorkspace";
import { ProjectedHoleSpec, TabAssemblyWorkspace } from "./components/TabAssemblyWorkspace";
import { FullRobotTemplate, ROBOT_TEMPLATES } from "./data/robotTemplates";
import type {
  AssemblySceneItem,
  AssemblyWireRoute,
  CadFeature,
  CadMeshData,
  CadPartDocument,
  CadResponse,
  CadStandardsResponse,
  HardwarePartManifest,
  LibraryAccessoryItem,
  MaterialProfile,
  SavedProjectSummary,
  SketchEntity,
} from "./types/robocad";
import {
  DEFAULT_TITLE_BLOCK,
  DisplayUnit,
  PaperSheetId,
  TitleBlockMeta,
} from "./utils/units";

const API_BASE = "http://127.0.0.1:18472";

interface OfficialMjcfCadPart extends CadPartDocument {
  stlPhysics?: CadResponse["physics"];
  stlDrawing2D?: CadResponse["drawing_2d"];
}

interface OfficialMjcfResponse {
  pose: string;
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
              message: "Khối 3D STL gốc từ pollen-robotics/microduck_rl",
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

type MainTab = "cad_2d" | "solid_3d" | "assembly_3d";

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
  const [microduckPose, setMicroduckPose] = useState<string>("STAND");

  const [cacheInfo, setCacheInfo] = useState<{ hit: boolean; hit_rate?: number } | null>(null);
  const [loadingCad, setLoadingCad] = useState(false);

  const reqSeqRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mjcfMeshCacheRef = useRef<Map<string, CadMeshData>>(new Map());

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
      const [matRes, stdRes, libRes, hwRes, projRes] = await Promise.all([
        fetch(`${API_BASE}/api/materials`),
        fetch(`${API_BASE}/api/cad/standards`),
        fetch(`${API_BASE}/api/library/fasteners`),
        fetch(`${API_BASE}/api/registry/parts`),
        fetch(`${API_BASE}/api/projects`),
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
    } catch {
      // Handled by health check
    }
  }, []);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const healthRes = await fetch(`${API_BASE}/health`);
        if (!healthRes.ok) throw new Error("Engine offline");
        const healthData = await healthRes.json();
        setEngineOnline(true);

        const caps: string[] = Array.isArray(healthData.capabilities) ? healthData.capabilities : [];
        if (!caps.includes("library_crud") || !caps.includes("mjcf_templates")) {
          setEngineError(
            "Python Sidecar đang chạy phiên bản cũ (thiếu API mẫu STL MicroDuck). Hãy tắt terminal server cũ và chạy lại: engines\\.venv\\Scripts\\python.exe engines\\server.py"
          );
          setStatusMsg("Cần khởi động lại engines/server.py bản mới");
        } else {
          setEngineError(null);
          setStatusMsg(`Sẵn sàng — OpenCascade CAD + MuJoCo STL v${healthData.version ?? "3.5"}`);
        }

        await refreshLibraries();
      } catch {
        setEngineOnline(false);
        setEngineError(
          "Không kết nối được Python Sidecar tại http://127.0.0.1:18472. Hãy chạy: engines\\.venv\\Scripts\\python.exe engines\\server.py"
        );
        setStatusMsg("Chưa kết nối được Python Sidecar tại cổng 18472");
      }
    };
    bootstrap();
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

  // Tự động thêm lệnh Đùn khối khi chuyển sang Tab 2 nếu phác thảo có biên dạng chưa đùn
  const openSolid3DTab = useCallback(() => {
    if (activePart) {
      const validIds = new Set(activePart.sketches.map((s) => s.id));
      const cleaned = activePart.features.map((f) => {
        if (
          (f.type === "extrude_boss" || f.type === "extrude_cut" || f.type === "revolve_boss") &&
          f.sketch_id &&
          !validIds.has(f.sketch_id)
        ) {
          return { ...f, sketch_id: activePart.activeSketchId };
        }
        return f;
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
            height_mm: 5,
            z_offset_mm: 0,
            symmetric: false,
            apply_sketch_cuts: true,
          });
        }
      }
      if (added.length > 0 || cleaned !== activePart.features) {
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
      const res = await fetch(`${API_BASE}/api/cad/build-model`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sketches: activePart.sketches,
          features: activePart.features,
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
      ({ cadResponse: _cr, originalStlResponse: _osr, ...rest }) => rest
    );
    const strippedAsm = onlyPart ? [] : assemblyItems.map(({ meshData: _m, ...rest }) => rest);
    const wires = onlyPart ? [] : assemblyWires;
    return {
      format: "robocad-studio-project",
      version: "3.5",
      saved_at: new Date().toISOString(),
      unit,
      paperSheet,
      titleBlock,
      parts: strippedParts,
      assemblyItems: strippedAsm,
      assemblyWires: wires,
    };
  };

  // Nạp toàn bộ bản mẫu Robot (VD: MicroDuck chính hãng Pollen Robotics STL / Rover SLAM)
  const handleLoadRobotTemplate = async (
    tpl: FullRobotTemplate,
    targetTab: "cad_2d" | "assembly_3d"
  ) => {
    setLoadingTemplateId(tpl.id);
    setStatusMsg(
      tpl.mjcfEndpoint
        ? `Đang nạp 16 bản vẽ STL 2D/3D và 67 chi tiết lắp ghép chính hãng từ "${tpl.name}"...`
        : `Đang dựng ${tpl.parts.length} chi tiết CAD của mẫu "${tpl.name}" bằng OpenCascade...`
    );
    try {
      const clonedParts: CadPartDocument[] = structuredClone(tpl.parts);
      const clonedAsm: AssemblySceneItem[] = structuredClone(tpl.assemblyItems);
      const clonedWires: AssemblyWireRoute[] = structuredClone(tpl.assemblyWires);

      const mjcfPromise: Promise<OfficialMjcfResponse | null> = tpl.mjcfEndpoint
        ? fetch(`${API_BASE}${tpl.mjcfEndpoint}`).then(async (res) => {
            if (!res.ok) {
              throw new Error(`HTTP ${res.status} khi nạp ${tpl.mjcfEndpoint}`);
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
        finalWires = hydrated.wires;
        setMicroduckPose(mjcfPayload.pose || "STAND");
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
        finalWires = clonedWires;
      }

      if (finalParts.length === 0) {
        finalParts = [createBlankPart(1)];
      }

      setUnit(tpl.unit);
      setPaperSheet(tpl.paperSheet);
      setTitleBlock(tpl.titleBlock);
      setCurrentProjectName(tpl.id);
      setParts(finalParts);
      setActivePartId(finalParts[0].id);
      setAssemblyItems(finalAsm);
      setAssemblyWires(finalWires);
      setActiveTab(targetTab);
      setStatusMsg(
        `Đã nạp mẫu "${tpl.name}" (${finalParts.length} chi tiết STL 2D/3D, ${finalAsm.length} thành phần lắp ghép, ${finalWires.length} dây điện)`
      );
    } catch (err) {
      setStatusMsg(
        `Không nạp được mẫu STL MicroDuck (${err instanceof Error ? err.message : "Lỗi kết nối"}). Hãy khởi động lại engines/server.py!`
      );
    } finally {
      setLoadingTemplateId(null);
    }
  };

  // Đổi tư thế thực từ MuJoCo Keyframe (STAND / INIT / SIT / FOLD) cho MicroDuck chính hãng
  const handleSwitchMicroduckPose = async (pose: "STAND" | "INIT" | "SIT" | "FOLD") => {
    try {
      setStatusMsg(`Đang chuyển MicroDuck sang tư thế ${pose}...`);
      const res = await fetch(`${API_BASE}/api/templates/microduck-official?pose=${pose}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as OfficialMjcfResponse;
      const hydrated = hydrateOfficialMjcfAssembly(payload, mjcfMeshCacheRef.current);
      mjcfMeshCacheRef.current = hydrated.meshMap;
      setAssemblyItems((prev) => {
        const extraUserItems = prev.filter((it) => !it.ref_id.startsWith("mjcf_microduck_"));
        return [...hydrated.items, ...extraUserItems];
      });
      setMicroduckPose(pose);
      setStatusMsg(`Đã chuyển MicroDuck sang tư thế ${pose} (67 chi tiết STL chính hãng)`);
    } catch {
      setStatusMsg("Không đổi được tư thế MicroDuck (kiểm tra Python Sidecar)");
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
      setStatusMsg(`Đã lưu bản vẽ "${name}" vào Kho (workspace/projects/)`);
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
      setStatusMsg(`Đã lưu riêng chi tiết "${name}" vào Kho bản vẽ`);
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
    if (Array.isArray(parsed.parts) && parsed.parts.length > 0) {
      const loadedParts = parsed.parts as CadPartDocument[];
      setParts(loadedParts);
      setActivePartId(loadedParts[0].id);
    } else if (Array.isArray(parsed.sketches) && parsed.sketches.length > 0) {
      const p = createBlankPart(1);
      p.sketches = parsed.sketches as CadPartDocument["sketches"];
      p.activeSketchId = p.sketches[0].id;
      p.features = (parsed.features as CadFeature[]) ?? [];
      p.placedAccessories = (parsed.placedAccessories as CadPartDocument["placedAccessories"]) ?? [];
      setParts([p]);
      setActivePartId(p.id);
    }
    if (Array.isArray(parsed.assemblyItems)) {
      const loadedAsm = parsed.assemblyItems as AssemblySceneItem[];
      setAssemblyItems(loadedAsm);
      if (loadedAsm.some((it) => it.ref_id.startsWith("mjcf_microduck_") && !it.meshData)) {
        fetch(`${API_BASE}/api/templates/microduck-official?pose=STAND`)
          .then((r) => (r.ok ? (r.json() as Promise<OfficialMjcfResponse>) : null))
          .then((payload) => {
            if (!payload) return;
            const { meshMap } = hydrateOfficialMjcfAssembly(payload, mjcfMeshCacheRef.current);
            mjcfMeshCacheRef.current = meshMap;
            setAssemblyItems((prev) =>
              prev.map((it) => {
                if (!it.ref_id.startsWith("mjcf_microduck_") || it.meshData) return it;
                const key = it.mesh_key || it.ref_id.replace(/^mjcf_microduck_/, "");
                return { ...it, meshData: meshMap.get(key) ?? null };
              })
            );
          })
          .catch(() => {});
      }
    } else {
      setAssemblyItems([]);
    }
    if (Array.isArray(parsed.assemblyWires)) {
      setAssemblyWires(parsed.assemblyWires as AssemblyWireRoute[]);
    } else {
      setAssemblyWires([]);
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

  // Global Ctrl+S shortcut to quick-save drawing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleQuickSaveDrawing();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleQuickSaveDrawing]);

  // Download standalone .robocad.json file
  const handleSaveProject = () => {
    const doc = buildSerializableDoc();
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${currentProjectName || titleBlock.drawingCode || "robocad"}.robocad.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg(`Đã tải file ${currentProjectName}.robocad.json`);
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
    if (!activePart || activePart.features.length === 0) {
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
        }
      : null;

  return (
    <div className="studio-shell">
      {/* Thanh tiêu đề 3 Tab: AutoCAD 2D -> SolidWorks 3D -> Lắp ghép 3D (Khung + Board + Motor) */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Box size={15} />
          </div>
          <span>RoboCAD Studio</span>
        </div>

        <div className="segmented">
          <button
            className={`seg-btn ${activeTab === "cad_2d" ? "active" : ""}`}
            onClick={() => setActiveTab("cad_2d")}
          >
            <PenTool size={13} /> 1. Bản vẽ 2D (AutoCAD)
          </button>
          <button
            className={`seg-btn ${activeTab === "solid_3d" ? "active" : ""}`}
            onClick={openSolid3DTab}
          >
            <Box size={13} /> 2. Dựng khối 3D (SolidWorks)
          </button>
          <button
            className={`seg-btn ${activeTab === "assembly_3d" ? "active" : ""}`}
            onClick={() => setActiveTab("assembly_3d")}
          >
            <Layers size={13} /> 3. Lắp ghép 3D ({assemblyItems.length})
          </button>
        </div>

        <div className="btn-row">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.robocad.json"
            style={{ display: "none" }}
            onChange={handleLoadProjectFile}
          />
          <button className="btn" style={{ borderColor: "#38bdf8", color: "#7dd3fc" }} title="Mở bản mẫu Robot hoàn chỉnh (MicroDuck, Rover SLAM)" onClick={() => setShowTemplates(true)}>
            <Sparkles size={12} /> Mẫu robot
          </button>
          <button className="btn" title="Mở / Quản lý nhiều bản vẽ đã lưu" onClick={() => setShowSavedDrawings(true)}>
            <FolderOpen size={12} /> Kho bản vẽ ({savedProjects.length})
          </button>
          <button className="btn" title="Lưu nhanh bản vẽ hiện tại (Ctrl+S)" onClick={handleQuickSaveDrawing}>
            <Save size={12} /> Lưu nhanh
          </button>
          <span className="tool-divider" />
          <button className="btn" onClick={() => exportFile("dxf")}>
            <Download size={12} /> DXF
          </button>
          <button className="btn" onClick={() => exportFile("stl")}>
            <Download size={12} /> STL
          </button>
          <button className="btn" onClick={() => exportFile("3mf")}>
            <Download size={12} /> 3MF
          </button>
          <button className="btn btn-primary" onClick={() => exportFile("step")}>
            <Download size={12} /> STEP
          </button>
        </div>
      </header>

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
          onExportDxf={() => exportFile("dxf")}
          onGoTo3D={openSolid3DTab}
        />
      )}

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
          onSendToAssembly={handleSendPartToAssembly}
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
          onOpenTemplates={() => setShowTemplates(true)}
          microduckPose={microduckPose}
          onSwitchMicroduckPose={handleSwitchMicroduckPose}
          onProjectMountingHoles={handleProjectMountingHoles}
          unit={unit}
          onRefreshLibraries={refreshLibraries}
          onStatus={setStatusMsg}
        />
      )}

      {showTemplates && (
        <RobotTemplatesModal
          templates={ROBOT_TEMPLATES}
          loadingId={loadingTemplateId}
          onClose={() => setShowTemplates(false)}
          onLoadTemplate={handleLoadRobotTemplate}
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

      <footer className="statusbar">
        <span>
          <span
            className="status-dot"
            style={{ background: engineOnline ? "#22c55e" : "#ef4444" }}
          />
          {statusMsg}
        </span>
        <span>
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
