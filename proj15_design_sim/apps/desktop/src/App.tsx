import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Box,
  Cpu,
  Download,
  FileText,
  Flame,
  GitCompare,
  Layers,
  Play,
  Ruler,
  Scissors,
  ShieldCheck,
  Sliders,
  Target,
  Wrench,
} from "lucide-react";
import {
  CadViewport,
  CaliperMeasurement,
  HeatmapMode,
  SectionAxis,
  ViewportMode,
} from "./components/CadViewport";
import { TelemetryCharts } from "./components/TelemetryCharts";
import type {
  AssemblyAnalysis,
  CadMeshData,
  CadResponse,
  DesignSnapshot,
  FeaResult,
  HardwarePartManifest,
  MaterialProfile,
  PhysicsInfo,
  RobotTemplate,
  SimulationResult,
  SlicerResult,
  SnapshotComparison,
} from "./types/robocad";

const API_BASE = "http://127.0.0.1:18472";

type TabId = "cad" | "assembly" | "sim" | "fea" | "slicer";
type WizardType = "plate" | "spur_gear" | "extrusion" | "servo_mount" | "enclosure";

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>("cad");
  const [engineOnline, setEngineOnline] = useState(false);
  const [statusMsg, setStatusMsg] = useState("[INFO] Connecting to RoboCAD Python Engine...");

  // Materials & Registry
  const [materials, setMaterials] = useState<Record<string, MaterialProfile>>({});
  const [registryParts, setRegistryParts] = useState<HardwarePartManifest[]>([]);
  const [templates, setTemplates] = useState<RobotTemplate[]>([]);

  // Phase 1: CAD & Parametric Wizards
  const [wizardType, setWizardType] = useState<WizardType>("plate");
  const [plateLength, setPlateLength] = useState(100);
  const [plateWidth, setPlateWidth] = useState(60);
  const [plateThickness, setPlateThickness] = useState(4);
  const [holeDiameter, setHoleDiameter] = useState(3.2);
  const [gearModule, setGearModule] = useState(2.0);
  const [gearTeeth, setGearTeeth] = useState(20);
  const [gearThickness, setGearThickness] = useState(8);
  const [extrusionProfile, setExtrusionProfile] = useState(20);
  const [extrusionLength, setExtrusionLength] = useState(150);
  const [servoModel, setServoModel] = useState("STS3215");
  const [encHeight, setEncHeight] = useState(24);
  const [materialId, setMaterialId] = useState("PLA_Standard");
  const [infill, setInfill] = useState(0.4);
  const [orientation, setOrientation] = useState("XY");
  const [applyTolerance, setApplyTolerance] = useState(false);

  const [meshData, setMeshData] = useState<CadMeshData | null>(null);
  const [physics, setPhysics] = useState<PhysicsInfo | null>(null);
  const [cacheInfo, setCacheInfo] = useState<{ hit: boolean; hit_rate?: number } | null>(null);
  const [selectedFace, setSelectedFace] = useState<number | null>(null);
  const [loadingCad, setLoadingCad] = useState(false);

  // Viewport Tools
  const [viewportMode, setViewportMode] = useState<ViewportMode>("part");
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>("none");
  const [sectionAxis, setSectionAxis] = useState<SectionAxis>("off");
  const [sectionOffset, setSectionOffset] = useState(0);
  const [caliperEnabled, setCaliperEnabled] = useState(false);
  const [caliper, setCaliper] = useState<CaliperMeasurement>({ p1: null, p2: null });
  const [showComAndSupport, setShowComAndSupport] = useState(true);

  // Phase 2: Assembly & Templates
  const [selectedTemplateId, setSelectedTemplateId] = useState("4_wheel_rover");
  const [assemblyAnalysis, setAssemblyAnalysis] = useState<AssemblyAnalysis | null>(null);
  const [pcbStandoffInfo, setPcbStandoffInfo] = useState<string | null>(null);

  // Phase 3: MuJoCo Simulation & Real-to-Sim Calibration
  const [simController, setSimController] = useState("diff_drive");
  const [simDuration, setSimDuration] = useState(2.0);
  const [simFriction, setSimFriction] = useState(0.85);
  const [dropHeight, setDropHeight] = useState(0.0);
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [runningSim, setRunningSim] = useState(false);
  const [measuredMassG, setMeasuredMassG] = useState("");
  const [measuredSlipDeg, setMeasuredSlipDeg] = useState("");

  // Phase 4: FEA, Fatigue & Thermal
  const [jointForceN, setJointForceN] = useState(25);
  const [shockForceN, setShockForceN] = useState(0);
  const [surfacePressure, setSurfacePressure] = useState(0.02);
  const [heatLoadW, setHeatLoadW] = useState(3.5);
  const [ambientTempC, setAmbientTempC] = useState(25);
  const [feaResult, setFeaResult] = useState<FeaResult | null>(null);
  const [runningFea, setRunningFea] = useState(false);

  // Phase 5: Slicer, A/B Snapshots & Reports
  const [wallLoops, setWallLoops] = useState(3);
  const [layerHeight, setLayerHeight] = useState(0.2);
  const [slicerResult, setSlicerResult] = useState<SlicerResult | null>(null);
  const [snapshots, setSnapshots] = useState<DesignSnapshot[]>([]);
  const [snapLabel, setSnapLabel] = useState("Rev A - PLA 40%");
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");
  const [comparison, setComparison] = useState<SnapshotComparison | null>(null);

  const wizardParams = useMemo(() => {
    if (wizardType === "plate") {
      return {
        length: plateLength,
        width: plateWidth,
        thickness: plateThickness,
        hole_diameter: holeDiameter,
      };
    }
    if (wizardType === "spur_gear") {
      return {
        module: gearModule,
        teeth: gearTeeth,
        thickness: gearThickness,
        bore_diameter: holeDiameter,
      };
    }
    if (wizardType === "extrusion") {
      return { profile_size: extrusionProfile, length: extrusionLength };
    }
    if (wizardType === "servo_mount") {
      return { servo_model: servoModel, wall_thickness: Math.max(2.5, plateThickness) };
    }
    return {
      length: Math.max(60, plateLength),
      width: Math.max(40, plateWidth),
      height: encHeight,
      wall_thickness: 2.4,
    };
  }, [
    wizardType,
    plateLength,
    plateWidth,
    plateThickness,
    holeDiameter,
    gearModule,
    gearTeeth,
    gearThickness,
    extrusionProfile,
    extrusionLength,
    servoModel,
    encHeight,
  ]);

  // Initial bootstrap fetch
  useEffect(() => {
    const bootstrap = async () => {
      try {
        const healthRes = await fetch(`${API_BASE}/health`);
        if (!healthRes.ok) throw new Error("Engine offline");
        setEngineOnline(true);
        setStatusMsg("[SUCCESS] Connected to RoboCAD Python Engine (127.0.0.1:18472)");

        const [matRes, regRes, tplRes, snapRes] = await Promise.all([
          fetch(`${API_BASE}/api/materials`),
          fetch(`${API_BASE}/api/registry/parts`),
          fetch(`${API_BASE}/api/templates`),
          fetch(`${API_BASE}/api/snapshots`),
        ]);
        setMaterials(await matRes.json());
        const regJson = await regRes.json();
        setRegistryParts(regJson.parts || []);
        const tplJson = await tplRes.json();
        setTemplates(tplJson.templates || []);
        const snapJson = await snapRes.json();
        setSnapshots(snapJson.snapshots || []);
      } catch {
        setEngineOnline(false);
        setStatusMsg("[ERROR] Python sidecar unreachable at 127.0.0.1:18472");
      }
    };
    bootstrap();
  }, []);

  // Rebuild parametric part whenever parameters change
  const rebuildPart = useCallback(async () => {
    setLoadingCad(true);
    try {
      const res = await fetch(`${API_BASE}/api/cad/wizard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wizard_type: wizardType,
          params: wizardParams,
          material_id: materialId,
          infill,
          apply_tolerance: applyTolerance,
          orientation,
        }),
      });
      if (!res.ok) throw new Error("CAD rebuild failed");
      const data: CadResponse = await res.json();
      setMeshData({
        vertices: data.vertices,
        indices: data.indices,
        face_ranges: data.face_ranges,
        face_metadata: data.face_metadata,
      });
      setPhysics(data.physics);
      if (data.cache) {
        setCacheInfo({ hit: data.cache.hit, hit_rate: data.cache.hit_rate });
      }
      setEngineOnline(true);
    } catch {
      setStatusMsg("[ERROR] Failed to generate B-Rep geometry from CAD kernel");
    } finally {
      setLoadingCad(false);
    }
  }, [wizardType, wizardParams, materialId, infill, applyTolerance, orientation]);

  useEffect(() => {
    rebuildPart();
  }, [rebuildPart]);

  // Load assembly template analysis
  const loadTemplate = useCallback(async (tid: string) => {
    setSelectedTemplateId(tid);
    try {
      const res = await fetch(`${API_BASE}/api/templates/${tid}/analyze`);
      if (!res.ok) throw new Error("Template analyze failed");
      const data: AssemblyAnalysis = await res.json();
      setAssemblyAnalysis(data);
      setViewportMode("assembly");
      const tpl = templates.find((t) => t.id === tid);
      if (tpl?.default_controller) {
        setSimController(tpl.default_controller);
      }
      setStatusMsg(`[INFO] Loaded robot template: ${data.name}`);
    } catch {
      setStatusMsg("[ERROR] Could not analyze robot template");
    }
  }, [templates]);

  const previewRegistryPart = async (partId: string) => {
    setStatusMsg(`[INFO] Loading Smart Hardware Registry STEP/B-Rep: ${partId}`);
    try {
      const res = await fetch(`${API_BASE}/api/registry/parts/${partId}/mesh`);
      const data: CadResponse = await res.json();
      setMeshData({
        vertices: data.vertices,
        indices: data.indices,
        face_ranges: data.face_ranges,
        face_metadata: data.face_metadata,
      });
      setPhysics(data.physics);
      setViewportMode("part");
      setHeatmapMode("none");
      setStatusMsg(`[SUCCESS] Loaded hardware module: ${partId}`);
    } catch {
      setStatusMsg(`[ERROR] Could not preview hardware module: ${partId}`);
    }
  };

  const runPcbStandoffs = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/assembly/pcb-standoffs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ part_id: "esp32_devkit_v1", standoff_height_mm: 6.0, material_id: materialId }),
      });
      const data = await res.json();
      setPcbStandoffInfo(
        `Generated ${data.count} standoffs for ${data.pcb_name} (pilot hole ${data.standoffs?.[0]?.pilot_hole_diameter_mm ?? 2.4} mm)`
      );
    } catch {
      setPcbStandoffInfo("Failed to generate PCB standoffs");
    }
  };

  const runSimulation = async () => {
    setRunningSim(true);
    setStatusMsg("[INFO] Running MuJoCo physics & battery voltage sag simulation...");
    try {
      const res = await fetch(`${API_BASE}/api/sim/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_id: selectedTemplateId,
          controller: simController,
          duration_s: simDuration,
          surface_friction: simFriction,
          drop_height_m: dropHeight,
        }),
      });
      const data: SimulationResult = await res.json();
      setSimResult(data);
      setStatusMsg(
        `[SUCCESS] Simulation finished (${data.solver_backend}) | Peak shock ${data.peak_shock_force_n} N`
      );
    } catch {
      setStatusMsg("[ERROR] MuJoCo simulation failed");
    } finally {
      setRunningSim(false);
    }
  };

  const runCalibration = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/calibration/material`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          material_id: materialId,
          simulated_mass_g: physics ? physics.mass_kg * 1000 : undefined,
          measured_mass_g: measuredMassG ? Number(measuredMassG) : undefined,
          measured_slip_angle_deg: measuredSlipDeg ? Number(measuredSlipDeg) : undefined,
        }),
      });
      const data = await res.json();
      setStatusMsg(
        `[SUCCESS] Calibrated ${materialId}: mass_factor=${data.updated.calibration_mass_factor}, mu=${data.updated.friction_sliding}`
      );
      const matRes = await fetch(`${API_BASE}/api/materials`);
      setMaterials(await matRes.json());
      rebuildPart();
    } catch {
      setStatusMsg("[ERROR] Real-to-Sim calibration failed");
    }
  };

  const runFea = async () => {
    setRunningFea(true);
    setStatusMsg("[INFO] Running orthotropic FEA, S-N fatigue, and thermal analysis...");
    try {
      const res = await fetch(`${API_BASE}/api/fea/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wizard_type: wizardType,
          params: wizardParams,
          material_id: materialId,
          infill,
          target_face_id: selectedFace,
          joint_force_n: jointForceN,
          shock_force_n: shockForceN,
          surface_pressure_mpa: surfacePressure,
          print_orientation: orientation,
          heat_load_w: heatLoadW,
          ambient_temp_c: ambientTempC,
        }),
      });
      const data: FeaResult = await res.json();
      setFeaResult(data);
      setViewportMode("part");
      setHeatmapMode("stress");
      setStatusMsg(
        `[SUCCESS] FEA complete: SF=${data.structural.safety_factor}, Recommended=${data.orientation_advisor.recommended}`
      );
    } catch {
      setStatusMsg("[ERROR] FEA solver error");
    } finally {
      setRunningFea(false);
    }
  };

  const runSlicer = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/slicer/estimate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wizard_type: wizardType,
          params: wizardParams,
          material_id: materialId,
          infill,
          wall_loops: wallLoops,
          layer_height_mm: layerHeight,
          orientation,
        }),
      });
      const data: SlicerResult = await res.json();
      setSlicerResult(data);
      setStatusMsg(`[SUCCESS] Slicer estimate: ${data.filament_mass_g} g, ${data.estimated_print_time_min} min`);
    } catch {
      setStatusMsg("[ERROR] Slicer estimation failed");
    }
  };

  const exportFile = async (fmt: "stl" | "step" | "3mf") => {
    try {
      const res = await fetch(`${API_BASE}/api/cad/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wizard_type: wizardType,
          params: wizardParams,
          material_id: materialId,
          format: fmt,
          apply_tolerance: true,
          orientation,
          filename: `robocad_${wizardType}`,
        }),
      });
      const data = await res.json();
      setStatusMsg(`[SUCCESS] Exported ${fmt.toUpperCase()} to ${data.path} (${data.size_bytes} bytes)`);
    } catch {
      setStatusMsg(`[ERROR] Export ${fmt.toUpperCase()} failed`);
    }
  };

  const handleSaveSnapshot = async () => {
    try {
      const peakTorque = simResult?.actuators?.length
        ? Math.max(...simResult.actuators.map((a) => a.peak_torque_nm))
        : 0;
      const res = await fetch(`${API_BASE}/api/snapshots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: snapLabel || `${wizardType} (${materialId})`,
          material_id: materialId,
          wizard_type: wizardType,
          params: wizardParams,
          mass_g: slicerResult?.filament_mass_g ?? (physics ? Number((physics.mass_kg * 1000).toFixed(2)) : 0),
          com_mm: physics?.com_mm ?? [0, 0, 0],
          peak_torque_nm: peakTorque,
          safety_factor: feaResult?.structural.safety_factor ?? 0,
          max_temp_c: feaResult?.thermal.max_temp_c ?? 25,
          print_time_min: slicerResult?.estimated_print_time_min ?? 0,
          estimated_cost_usd: slicerResult?.estimated_cost_usd ?? 0,
        }),
      });
      const created: DesignSnapshot = await res.json();
      setSnapshots((prev) => [created, ...prev]);
      setStatusMsg(`[SUCCESS] Saved design snapshot: ${created.label}`);
    } catch {
      setStatusMsg("[ERROR] Failed to save snapshot");
    }
  };

  const handleCompareSnapshots = async () => {
    if (!compareA || !compareB) return;
    try {
      const res = await fetch(`${API_BASE}/api/snapshots/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_a: compareA, id_b: compareB }),
      });
      setComparison(await res.json());
    } catch {
      setStatusMsg("[ERROR] Snapshot comparison failed");
    }
  };

  const handleGenerateReport = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/report/html`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `RoboCAD Report - ${wizardType.toUpperCase()} (${materialId})`,
          cad_physics: physics,
          fea: feaResult,
          simulation: simResult,
          slicer: slicerResult,
        }),
      });
      const data = await res.json();
      setStatusMsg(`[SUCCESS] Technical report written to ${data.path}`);
      const blob = new Blob([data.html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
    } catch {
      setStatusMsg("[ERROR] Failed to export technical report");
    }
  };

  const handleCaliperPick = (pt: [number, number, number]) => {
    setCaliper((prev) => {
      if (!prev.p1 || (prev.p1 && prev.p2)) {
        return { p1: pt, p2: null };
      }
      return { p1: prev.p1, p2: pt };
    });
  };

  const caliperDist = useMemo(() => {
    if (!caliper.p1 || !caliper.p2) return null;
    const dx = caliper.p2[0] - caliper.p1[0];
    const dy = caliper.p2[1] - caliper.p1[1];
    const dz = caliper.p2[2] - caliper.p1[2];
    return {
      total: Math.hypot(dx, dy, dz).toFixed(2),
      dx: Math.abs(dx).toFixed(2),
      dy: Math.abs(dy).toFixed(2),
      dz: Math.abs(dz).toFixed(2),
    };
  }, [caliper]);

  const activeHeatmapValues = useMemo(() => {
    if (!feaResult || heatmapMode === "none") return null;
    return heatmapMode === "stress" ? feaResult.heatmaps.stress_mpa : feaResult.heatmaps.temperature_c;
  }, [feaResult, heatmapMode]);

  return (
    <div className="studio-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="brand">
          <Box size={18} color="#38bdf8" />
          <span>RoboCAD Studio</span>
          <span className="brand-badge">v2.3</span>
        </div>

        <nav className="nav-tabs">
          <button
            className={`tab-btn ${activeTab === "cad" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("cad");
              setViewportMode("part");
            }}
          >
            <Sliders size={14} /> CAD & Wizards
          </button>
          <button
            className={`tab-btn ${activeTab === "assembly" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("assembly");
              if (!assemblyAnalysis) loadTemplate(selectedTemplateId);
              else setViewportMode("assembly");
            }}
          >
            <Layers size={14} /> Assembly & Registry
          </button>
          <button
            className={`tab-btn ${activeTab === "sim" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("sim");
              if (!assemblyAnalysis) loadTemplate(selectedTemplateId);
              else setViewportMode("assembly");
            }}
          >
            <Activity size={14} /> MuJoCo Sim
          </button>
          <button
            className={`tab-btn ${activeTab === "fea" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("fea");
              setViewportMode("part");
            }}
          >
            <Flame size={14} /> FEA & Thermal
          </button>
          <button
            className={`tab-btn ${activeTab === "slicer" ? "active" : ""}`}
            onClick={() => setActiveTab("slicer")}
          >
            <GitCompare size={14} /> Slicer & A/B
          </button>
        </nav>

        <div className="btn-row">
          <button className="btn" onClick={() => exportFile("stl")}>
            <Download size={13} /> STL
          </button>
          <button className="btn" onClick={() => exportFile("step")}>
            <Download size={13} /> STEP
          </button>
          <button className="btn btn-primary" onClick={handleGenerateReport}>
            <FileText size={13} /> HTML Report
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="workspace-body">
        <aside className="sidebar">
          {activeTab === "cad" && (
            <>
              <div className="section-card">
                <div className="section-title">
                  <Wrench size={14} /> Parametric Wizard
                </div>
                <select
                  className="select"
                  value={wizardType}
                  onChange={(e) => {
                    setWizardType(e.target.value as WizardType);
                    setHeatmapMode("none");
                    setSelectedFace(null);
                  }}
                >
                  <option value="plate">Mounting Plate (Rounded + 4 Holes)</option>
                  <option value="spur_gear">Spur Gear (Involute Profile)</option>
                  <option value="extrusion">Aluminum Extrusion (2020 / 3030 T-Slot)</option>
                  <option value="servo_mount">Servo Mount Bracket (STS3215 / MG996R)</option>
                  <option value="enclosure">Snap-Fit PCB Enclosure (Standoffs + USB)</option>
                </select>

                {(wizardType === "plate" || wizardType === "enclosure") && (
                  <>
                    <label className="field-label">
                      <span className="field-row">
                        <span>Length (mm)</span>
                        <b>{plateLength}</b>
                      </span>
                      <input type="range" min={50} max={220} value={plateLength} onChange={(e) => setPlateLength(Number(e.target.value))} />
                    </label>
                    <label className="field-label">
                      <span className="field-row">
                        <span>Width (mm)</span>
                        <b>{plateWidth}</b>
                      </span>
                      <input type="range" min={35} max={160} value={plateWidth} onChange={(e) => setPlateWidth(Number(e.target.value))} />
                    </label>
                  </>
                )}

                {wizardType === "plate" && (
                  <>
                    <label className="field-label">
                      <span className="field-row">
                        <span>Thickness (mm)</span>
                        <b>{plateThickness}</b>
                      </span>
                      <input type="range" min={2} max={15} step={0.5} value={plateThickness} onChange={(e) => setPlateThickness(Number(e.target.value))} />
                    </label>
                    <label className="field-label">
                      <span className="field-row">
                        <span>Hole Diameter (mm)</span>
                        <b>{holeDiameter}</b>
                      </span>
                      <input type="range" min={2} max={8} step={0.2} value={holeDiameter} onChange={(e) => setHoleDiameter(Number(e.target.value))} />
                    </label>
                  </>
                )}

                {wizardType === "spur_gear" && (
                  <>
                    <label className="field-label">
                      <span className="field-row">
                        <span>Teeth Count</span>
                        <b>{gearTeeth}</b>
                      </span>
                      <input type="range" min={10} max={44} value={gearTeeth} onChange={(e) => setGearTeeth(Number(e.target.value))} />
                    </label>
                    <label className="field-label">
                      <span className="field-row">
                        <span>Module (mm)</span>
                        <b>{gearModule}</b>
                      </span>
                      <input type="range" min={1} max={4} step={0.5} value={gearModule} onChange={(e) => setGearModule(Number(e.target.value))} />
                    </label>
                    <label className="field-label">
                      <span className="field-row">
                        <span>Face Width (mm)</span>
                        <b>{gearThickness}</b>
                      </span>
                      <input type="range" min={4} max={20} value={gearThickness} onChange={(e) => setGearThickness(Number(e.target.value))} />
                    </label>
                  </>
                )}

                {wizardType === "extrusion" && (
                  <>
                    <label className="field-label">
                      <span>Profile Standard</span>
                      <select className="select" value={extrusionProfile} onChange={(e) => setExtrusionProfile(Number(e.target.value))}>
                        <option value={20}>2020 V-Slot / T-Slot (20x20 mm)</option>
                        <option value={30}>3030 Heavy Frame (30x30 mm)</option>
                      </select>
                    </label>
                    <label className="field-label">
                      <span className="field-row">
                        <span>Rail Length (mm)</span>
                        <b>{extrusionLength}</b>
                      </span>
                      <input type="range" min={60} max={350} step={10} value={extrusionLength} onChange={(e) => setExtrusionLength(Number(e.target.value))} />
                    </label>
                  </>
                )}

                {wizardType === "servo_mount" && (
                  <label className="field-label">
                    <span>Servo Model</span>
                    <select className="select" value={servoModel} onChange={(e) => setServoModel(e.target.value)}>
                      <option value="STS3215">Feetech STS3215 (30kg.cm)</option>
                      <option value="MG996R">TowerPro MG996R (11kg.cm)</option>
                    </select>
                  </label>
                )}

                {wizardType === "enclosure" && (
                  <label className="field-label">
                    <span className="field-row">
                      <span>Enclosure Height (mm)</span>
                      <b>{encHeight}</b>
                    </span>
                    <input type="range" min={16} max={60} value={encHeight} onChange={(e) => setEncHeight(Number(e.target.value))} />
                  </label>
                )}
              </div>

              <div className="section-card">
                <div className="section-title">
                  <Cpu size={14} /> Material & DFM Tolerance
                </div>
                <select className="select" value={materialId} onChange={(e) => setMaterialId(e.target.value)}>
                  {Object.keys(materials).length > 0 ? (
                    Object.entries(materials).map(([key, m]) => (
                      <option key={key} value={key}>
                        {key} ({m.category})
                      </option>
                    ))
                  ) : (
                    <option value="PLA_Standard">PLA_Standard</option>
                  )}
                </select>

                {materials[materialId]?.category !== "metal_cnc" && (
                  <label className="field-label">
                    <span className="field-row">
                      <span>Infill Density</span>
                      <b>{Math.round(infill * 100)}%</b>
                    </span>
                    <input type="range" min={0.15} max={1.0} step={0.05} value={infill} onChange={(e) => setInfill(Number(e.target.value))} />
                  </label>
                )}

                <label className="field-label">
                  <span>Build Plate Orientation</span>
                  <select className="select" value={orientation} onChange={(e) => setOrientation(e.target.value)}>
                    <option value="XY">XY Flat (Max Bending Strength)</option>
                    <option value="XZ">XZ On-Edge</option>
                    <option value="YZ">YZ Upright</option>
                  </select>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                  <input type="checkbox" checked={applyTolerance} onChange={(e) => setApplyTolerance(e.target.checked)} />
                  Apply DFM hole tolerance (+{materials[materialId]?.tolerance_hole_mm ?? 0.2} mm)
                </label>
              </div>

              <div className="section-card">
                <div className="section-title">
                  <ShieldCheck size={14} /> B-Rep & MuJoCo Physics
                </div>
                {loadingCad ? (
                  <div>Computing OpenCascade B-Rep...</div>
                ) : physics ? (
                  <div className="metric-grid">
                    <div className="metric-box">
                      <div className="metric-k">Mass</div>
                      <div className="metric-v">{(physics.mass_kg * 1000).toFixed(2)} g</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Selected Face ID</div>
                      <div className="metric-v">{selectedFace !== null ? `#${selectedFace}` : "None"}</div>
                    </div>
                    <div className="metric-box" style={{ gridColumn: "1 / span 2" }}>
                      <div className="metric-k">Center of Mass (mm)</div>
                      <div className="metric-v" style={{ fontSize: 12 }}>
                        [{physics.com_mm.join(", ")}]
                      </div>
                    </div>
                    <div className="metric-box" style={{ gridColumn: "1 / span 2" }}>
                      <div className="metric-k">MuJoCo fullinertia (kg.m^2)</div>
                      <div style={{ fontSize: 10, color: "#94a3b8", marginTop: 2, wordBreak: "break-all" }}>
                        {physics.mujoco_fullinertia.join(", ")}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>Waiting for Python Engine...</div>
                )}
              </div>
            </>
          )}

          {activeTab === "assembly" && (
            <>
              <div className="section-card">
                <div className="section-title">
                  <Layers size={14} /> Multi-Robot Templates
                </div>
                <select className="select" value={selectedTemplateId} onChange={(e) => loadTemplate(e.target.value)}>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                {assemblyAnalysis && (
                  <div className="metric-grid">
                    <div className="metric-box">
                      <div className="metric-k">Total Mass</div>
                      <div className="metric-v">{assemblyAnalysis.total_mass_g} g</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Static Stability</div>
                      <div className="metric-v">
                        <span className={`badge ${assemblyAnalysis.static_stability.is_stable ? "badge-ok" : "badge-err"}`}>
                          {assemblyAnalysis.static_stability.is_stable ? "STABLE" : "TIP RISK"} ({assemblyAnalysis.static_stability.margin_mm} mm)
                        </span>
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Interferences</div>
                      <div className="metric-v">
                        <span className={`badge ${assemblyAnalysis.interference_count === 0 ? "badge-ok" : "badge-warn"}`}>
                          {assemblyAnalysis.interference_count} collisions
                        </span>
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Thermal Load</div>
                      <div className="metric-v">{assemblyAnalysis.total_heat_dissipation_w} W</div>
                    </div>
                  </div>
                )}
                <button className="btn" onClick={runPcbStandoffs}>
                  Auto-Generate ESP32 PCB Standoffs
                </button>
                {pcbStandoffInfo && <div style={{ fontSize: 11, color: "#86efac" }}>{pcbStandoffInfo}</div>}
              </div>

              <div className="section-card">
                <div className="section-title">
                  <Cpu size={14} /> Smart Hardware Registry (.STEP + .part.json)
                </div>
                <table className="mini-table">
                  <thead>
                    <tr>
                      <th>Component</th>
                      <th>Mass</th>
                      <th>3D</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registryParts.map((part) => (
                      <tr key={part.id}>
                        <td>{part.name}</td>
                        <td>{(part.physics.mass_kg * 1000).toFixed(0)}g</td>
                        <td>
                          <button className="tool-btn" onClick={() => previewRegistryPart(part.id)}>
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab === "sim" && (
            <>
              <div className="section-card">
                <div className="section-title">
                  <Play size={14} /> MuJoCo Dynamics & Shock Load
                </div>
                <label className="field-label">
                  <span>Robot Template</span>
                  <select className="select" value={selectedTemplateId} onChange={(e) => loadTemplate(e.target.value)}>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field-label">
                  <span>Controller Plugin</span>
                  <select className="select" value={simController} onChange={(e) => setSimController(e.target.value)}>
                    <option value="diff_drive">diff_drive.py (2-4 Wheel)</option>
                    <option value="mecanum">mecanum.py (Holonomic 4-Wheel)</option>
                    <option value="ik_quadruped">ik_quadruped.py (Trot Gait IK)</option>
                    <option value="onnx_runner">onnx_runner.py (RL Policy / MicroDuck)</option>
                  </select>
                </label>
                <label className="field-label">
                  <span className="field-row">
                    <span>Duration (s)</span>
                    <b>{simDuration}s</b>
                  </span>
                  <input type="range" min={0.5} max={5.0} step={0.5} value={simDuration} onChange={(e) => setSimDuration(Number(e.target.value))} />
                </label>
                <label className="field-label">
                  <span className="field-row">
                    <span>Surface Friction (mu)</span>
                    <b>{simFriction}</b>
                  </span>
                  <input type="range" min={0.2} max={1.2} step={0.05} value={simFriction} onChange={(e) => setSimFriction(Number(e.target.value))} />
                </label>
                <label className="field-label">
                  <span className="field-row">
                    <span>Drop / Stumble Test Height (m)</span>
                    <b>{dropHeight} m</b>
                  </span>
                  <input type="range" min={0} max={0.5} step={0.05} value={dropHeight} onChange={(e) => setDropHeight(Number(e.target.value))} />
                </label>
                <button className="btn btn-primary" disabled={runningSim} onClick={runSimulation}>
                  <Play size={14} /> {runningSim ? "Simulating..." : "Run MuJoCo Simulation"}
                </button>
              </div>

              {simResult && (
                <div className="section-card">
                  <div className="section-title">
                    <Activity size={14} /> Battery Sag & Actuator Sizing
                  </div>
                  <div className="metric-grid">
                    <div className="metric-box">
                      <div className="metric-k">Min Bus Voltage</div>
                      <div className="metric-v">
                        {simResult.battery.min_voltage_v} V{" "}
                        <span className={`badge ${simResult.battery.brownout_risk ? "badge-err" : "badge-ok"}`}>
                          {simResult.battery.brownout_risk ? "BROWNOUT" : "OK"}
                        </span>
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Est. Runtime</div>
                      <div className="metric-v">{simResult.battery.estimated_runtime_min} min</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Peak Shock Load</div>
                      <div className="metric-v">{simResult.peak_shock_force_n} N</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Est. BOM Cost</div>
                      <div className="metric-v">${simResult.bom.total_estimated_usd}</div>
                    </div>
                  </div>
                  <TelemetryCharts
                    data={simResult.time_series}
                    cutoffVoltage={simResult.battery.cutoff_voltage_v}
                  />
                  <table className="mini-table">
                    <thead>
                      <tr>
                        <th>Joint</th>
                        <th>Peak/RMS Nm</th>
                        <th>Load</th>
                      </tr>
                    </thead>
                    <tbody>
                      {simResult.actuators.map((a) => (
                        <tr key={a.joint_name}>
                          <td>{a.joint_name}</td>
                          <td>
                            {a.peak_torque_nm} / {a.rms_torque_nm}
                          </td>
                          <td>
                            <span className={`badge ${a.status === "OK" ? "badge-ok" : a.status === "MARGINAL" ? "badge-warn" : "badge-err"}`}>
                              {a.utilization_pct}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="section-card">
                <div className="section-title">
                  <Target size={14} /> Real-to-Sim Calibration ({materialId})
                </div>
                <input
                  className="input"
                  placeholder="Measured Scale Mass (g)"
                  value={measuredMassG}
                  onChange={(e) => setMeasuredMassG(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="Measured Incline Slip Angle (deg)"
                  value={measuredSlipDeg}
                  onChange={(e) => setMeasuredSlipDeg(e.target.value)}
                />
                <button className="btn" onClick={runCalibration}>
                  Update Material Calibration Library
                </button>
              </div>
            </>
          )}

          {activeTab === "fea" && (
            <>
              <div className="section-card">
                <div className="section-title">
                  <Flame size={14} /> External Loads & Thermal Input
                </div>
                <div style={{ fontSize: 11, color: "#94a3b8" }}>
                  Target Face ID: <b>{selectedFace !== null ? `#${selectedFace}` : "Auto Top Center (click mesh to pick)"}</b>
                </div>
                <label className="field-label">
                  <span className="field-row">
                    <span>Joint Reaction Force (N)</span>
                    <b>{jointForceN} N</b>
                  </span>
                  <input type="range" min={1} max={250} value={jointForceN} onChange={(e) => setJointForceN(Number(e.target.value))} />
                </label>
                <label className="field-label">
                  <span className="field-row">
                    <span>Impact / Shock Force (N)</span>
                    <b>{shockForceN} N</b>
                  </span>
                  <input type="range" min={0} max={300} value={shockForceN} onChange={(e) => setShockForceN(Number(e.target.value))} />
                </label>
                {simResult && (
                  <button
                    className="btn"
                    onClick={() => setShockForceN(Math.round(simResult.peak_shock_force_n))}
                  >
                    Import MuJoCo Peak Shock ({simResult.peak_shock_force_n} N)
                  </button>
                )}
                <label className="field-label">
                  <span className="field-row">
                    <span>Surface Pressure (MPa)</span>
                    <b>{surfacePressure}</b>
                  </span>
                  <input type="range" min={0} max={0.5} step={0.01} value={surfacePressure} onChange={(e) => setSurfacePressure(Number(e.target.value))} />
                </label>
                <label className="field-label">
                  <span className="field-row">
                    <span>Electronics / Servo Heat (W)</span>
                    <b>{heatLoadW} W</b>
                  </span>
                  <input type="range" min={0} max={15} step={0.5} value={heatLoadW} onChange={(e) => setHeatLoadW(Number(e.target.value))} />
                </label>
                <label className="field-label">
                  <span className="field-row">
                    <span>Ambient Temp (C)</span>
                    <b>{ambientTempC} C</b>
                  </span>
                  <input type="range" min={15} max={50} value={ambientTempC} onChange={(e) => setAmbientTempC(Number(e.target.value))} />
                </label>
                <button className="btn btn-primary" disabled={runningFea} onClick={runFea}>
                  <Flame size={14} /> {runningFea ? "Solving FEA..." : "Run Structural + Fatigue + Thermal FEA"}
                </button>
              </div>

              {feaResult && (
                <div className="section-card">
                  <div className="section-title">
                    <ShieldCheck size={14} /> FEA, Orientation & Thermal Results
                  </div>
                  <div className="metric-grid">
                    <div className="metric-box">
                      <div className="metric-k">Peak Von Mises</div>
                      <div className="metric-v">{feaResult.structural.peak_von_mises_mpa} MPa</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Safety Factor</div>
                      <div className="metric-v">
                        {feaResult.structural.safety_factor}{" "}
                        <span className={`badge ${feaResult.structural.status === "SAFE" ? "badge-ok" : feaResult.structural.status === "WARNING" ? "badge-warn" : "badge-err"}`}>
                          {feaResult.structural.status}
                        </span>
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">S-N Fatigue</div>
                      <div className="metric-v" style={{ fontSize: 11 }}>
                        {feaResult.fatigue.status} ({feaResult.fatigue.estimated_cycles.toLocaleString()})
                      </div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Peak Temp / Tg</div>
                      <div className="metric-v" style={{ fontSize: 12 }}>
                        {feaResult.thermal.max_temp_c}C / {feaResult.thermal.tg_celsius}C{" "}
                        <span className={`badge ${feaResult.thermal.status === "SAFE" ? "badge-ok" : "badge-err"}`}>
                          {feaResult.thermal.status === "SAFE" ? "SAFE" : "Tg RISK"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: 11, fontWeight: 600, color: "#cbd5e1", marginTop: 4 }}>
                    Auto Print-Orientation Advisor (Best: {feaResult.orientation_advisor.recommended})
                  </div>
                  <table className="mini-table">
                    <thead>
                      <tr>
                        <th>Orient.</th>
                        <th>Yield</th>
                        <th>SF</th>
                        <th>Z-Delam</th>
                      </tr>
                    </thead>
                    <tbody>
                      {feaResult.orientation_advisor.evaluations.map((ev) => (
                        <tr key={ev.orientation}>
                          <td><b>{ev.orientation}</b></td>
                          <td>{ev.effective_yield_mpa} MPa</td>
                          <td>{ev.safety_factor}</td>
                          <td>{ev.delamination_risk}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {activeTab === "slicer" && (
            <>
              <div className="section-card">
                <div className="section-title">
                  <Layers size={14} /> Slicer CLI Bridge (Orca / Prusa)
                </div>
                <label className="field-label">
                  <span className="field-row">
                    <span>Wall Loops</span>
                    <b>{wallLoops}</b>
                  </span>
                  <input type="range" min={2} max={6} value={wallLoops} onChange={(e) => setWallLoops(Number(e.target.value))} />
                </label>
                <label className="field-label">
                  <span className="field-row">
                    <span>Layer Height (mm)</span>
                    <b>{layerHeight}</b>
                  </span>
                  <input type="range" min={0.12} max={0.32} step={0.04} value={layerHeight} onChange={(e) => setLayerHeight(Number(e.target.value))} />
                </label>
                <button className="btn btn-primary" onClick={runSlicer}>
                  Slice & Sync Real Grams
                </button>
                {slicerResult && (
                  <div className="metric-grid">
                    <div className="metric-box">
                      <div className="metric-k">Filament Mass</div>
                      <div className="metric-v">{slicerResult.filament_mass_g} g</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Print Time</div>
                      <div className="metric-v">{slicerResult.estimated_print_time_min} min</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Layers</div>
                      <div className="metric-v">{slicerResult.layer_count}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-k">Material Cost</div>
                      <div className="metric-v">${slicerResult.estimated_cost_usd}</div>
                    </div>
                  </div>
                )}
              </div>

              <div className="section-card">
                <div className="section-title">
                  <GitCompare size={14} /> A/B Design Comparison
                </div>
                <input
                  className="input"
                  value={snapLabel}
                  onChange={(e) => setSnapLabel(e.target.value)}
                  placeholder="Snapshot label (e.g. Rev B PA-CF)"
                />
                <button className="btn" onClick={handleSaveSnapshot}>
                  Save Current Design Snapshot
                </button>

                {snapshots.length >= 2 && (
                  <>
                    <div className="btn-row">
                      <select className="select" style={{ flex: 1 }} value={compareA} onChange={(e) => setCompareA(e.target.value)}>
                        <option value="">Select A...</option>
                        {snapshots.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                      <select className="select" style={{ flex: 1 }} value={compareB} onChange={(e) => setCompareB(e.target.value)}>
                        <option value="">Select B...</option>
                        {snapshots.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                    <button className="btn btn-primary" onClick={handleCompareSnapshots}>
                      Compare A vs B
                    </button>
                  </>
                )}

                {comparison && (
                  <table className="mini-table">
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th>A</th>
                        <th>B</th>
                        <th>Delta</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparison.comparison.map((row) => (
                        <tr key={row.key}>
                          <td>{row.metric}</td>
                          <td>{row.a}</td>
                          <td>{row.b}</td>
                          <td>
                            <span className={`badge ${row.winner === "B" ? "badge-ok" : row.winner === "A" ? "badge-warn" : ""}`}>
                              {row.delta >= 0 ? `+${row.delta}` : row.delta}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </aside>

        {/* 3D Viewport & Floating Engineering Overlays */}
        <main className="viewport-pane">
          <div className="viewport-toolbar">
            <button
              className={`tool-btn ${!caliperEnabled ? "active" : ""}`}
              onClick={() => setCaliperEnabled(false)}
            >
              <Target size={12} /> Face Pick
            </button>
            <button
              className={`tool-btn ${caliperEnabled ? "active" : ""}`}
              onClick={() => {
                setCaliperEnabled((v) => !v);
                setCaliper({ p1: null, p2: null });
              }}
            >
              <Ruler size={12} /> Caliper
            </button>
            <button
              className={`tool-btn ${sectionAxis !== "off" ? "active" : ""}`}
              onClick={() =>
                setSectionAxis((prev) =>
                  prev === "off" ? "X" : prev === "X" ? "Y" : prev === "Y" ? "Z" : "off"
                )
              }
            >
              <Scissors size={12} /> Section: {sectionAxis}
            </button>
            {sectionAxis !== "off" && (
              <input
                type="range"
                min={-100}
                max={100}
                value={sectionOffset}
                onChange={(e) => setSectionOffset(Number(e.target.value))}
                style={{ width: 90 }}
              />
            )}
            <button
              className={`tool-btn ${showComAndSupport ? "active" : ""}`}
              onClick={() => setShowComAndSupport((v) => !v)}
            >
              CoM / Polygon
            </button>
            {feaResult && (
              <>
                <button
                  className={`tool-btn ${heatmapMode === "stress" ? "active" : ""}`}
                  onClick={() => setHeatmapMode(heatmapMode === "stress" ? "none" : "stress")}
                >
                  Stress Map
                </button>
                <button
                  className={`tool-btn ${heatmapMode === "thermal" ? "active" : ""}`}
                  onClick={() => setHeatmapMode(heatmapMode === "thermal" ? "none" : "thermal")}
                >
                  Thermal Map
                </button>
              </>
            )}
          </div>

          {caliperEnabled && (
            <div className="overlay-card">
              <div style={{ fontWeight: 600, color: "#fb7185", marginBottom: 4 }}>
                Quick Caliper Measurement
              </div>
              {caliperDist ? (
                <>
                  <div>Distance: <b>{caliperDist.total} mm</b></div>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>
                    dX={caliperDist.dx} | dY={caliperDist.dy} | dZ={caliperDist.dz}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 11, color: "#94a3b8" }}>
                  Click two points on the 3D model to measure distance (mm).
                </div>
              )}
            </div>
          )}

          {heatmapMode !== "none" && feaResult && (
            <div className="heatmap-legend">
              <div style={{ fontSize: 11, fontWeight: 600 }}>
                {heatmapMode === "stress" ? "Von Mises Stress (MPa)" : "Steady-State Temp (C)"}
              </div>
              <div className="legend-bar" />
              <div className="field-row" style={{ fontSize: 10, color: "#94a3b8" }}>
                <span>
                  {heatmapMode === "stress" ? "0.0 MPa" : `${feaResult.thermal.min_temp_c} C`}
                </span>
                <span>
                  {heatmapMode === "stress"
                    ? `${feaResult.structural.peak_von_mises_mpa} MPa`
                    : `${feaResult.thermal.max_temp_c} C`}
                </span>
              </div>
            </div>
          )}

          <CadViewport
            mode={viewportMode}
            meshData={meshData}
            assembly={assemblyAnalysis}
            selectedFace={selectedFace}
            onSelectFace={setSelectedFace}
            heatmapMode={heatmapMode}
            heatmapValues={activeHeatmapValues}
            sectionAxis={sectionAxis}
            sectionOffset={sectionOffset}
            caliperEnabled={caliperEnabled}
            caliper={caliper}
            onCaliperPick={handleCaliperPick}
            showComAndSupport={showComAndSupport}
          />
        </main>
      </div>

      {/* Bottom Status Bar */}
      <footer className="statusbar">
        <span>{statusMsg}</span>
        <span>
          Engine: <b>{engineOnline ? "ONLINE" : "OFFLINE"}</b> | Cache:{" "}
          <b>
            {cacheInfo
              ? `${cacheInfo.hit ? "HIT" : "MISS"} (${Math.round((cacheInfo.hit_rate ?? 0) * 100)}%)`
              : "N/A"}
          </b>
        </span>
      </footer>
    </div>
  );
}
