"""RoboCAD Studio Local Python Engineering Sidecar (FastAPI on 127.0.0.1:18472).

Exposes the 6-module v3.0 architecture:
  Tab 1: Part Studio & DFM (3D Print + 2D Laser/CNC Cut, ISO Fasteners, DFM, DXF/STL/STEP/3MF)
  Tab 2: Assembly Engine & Smart Hardware Registry (Mate Connectors, CoM/Support Polygon, Templates)
  Tab 3: Unified Sim Core (MuJoCo Locomotion, Controllers, Battery Voltage Sag, Calibration)
  Tab 4: Environment, Loads & FEA (Orthotropic Stress, Print Orientation, Fatigue S-N, Thermal Tg)
  Tab 5: Slicer CLI Bridge, A/B Snapshots & HTML/PDF Technical Report
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import tempfile
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
import uvicorn

ENGINES_DIR = Path(__file__).resolve().parent
BASE_DIR = ENGINES_DIR.parent
for p in (str(BASE_DIR), str(ENGINES_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from engines.ai_copilot.designer import (
    generate_or_edit_design,
    list_ollama_models,
    load_ai_config,
    public_ai_config,
    save_ai_config,
    test_ai_connection,
)
from engines.ai_copilot.pipeline import run_full_7tab_pipeline
from engines.assembly_engine.mate_system import (
    analyze_assembly,
    generate_pcb_standoffs,
    load_robot_templates,
    solve_assembly_mates,
)
from engines.assembly_engine.mesh_collision import (
    check_assembly_mesh_collisions,
    export_assembly_3d_file,
    export_assembly_step_file,
)
from engines.assembly_engine.mjcf_loader import (
    build_technical_drawing_from_mesh,
    discover_mjcf_templates,
    export_3view_production_dxf,
    export_3view_production_dxf_from_mesh,
    import_mjcf_template_zip,
    load_generic_mjcf_template,
    load_official_microduck,
    slice_upright_mesh_sections,
)
from engines.cache_manager import ContentAddressableCache
from engines.cad_kernel.feature_engine import evaluate_feature_tree, evaluate_feature_tree_with_bodies
from engines.cad_kernel.sketch_boolean import run_sketch_boolean
from engines.cad_kernel.sketch_topology import (
    analyze_sketch_topology,
    apply_sketch_regions,
    extend_line_at_point,
    project_face_to_sketch,
    trim_segment_at_point,
)
from engines.cad_kernel.hardware_shapes import (
    get_hardware_part_preview,
    import_external_cad_part,
    load_hardware_registry,
)
from engines.cad_kernel.library_manager import (
    build_library_accessory_shape,
    delete_fastener_item,
    delete_material_profile,
    load_fastener_catalog,
    upsert_fastener_item,
    upsert_material_profile,
)
from engines.cad_kernel.parametric_cad import (
    analyze_fdm_overhangs,
    apply_print_orientation,
    export_mesh_and_physics,
    export_part_file,
    extract_2d_cutting_profile,
    import_dxf_to_sketch_entities,
    pack_mesh_binary,
)
from engines.cad_kernel.cnc_cam import CNC_MATERIALS, generate_cnc_gcode
from engines.cad_kernel.standards import (
    ISO_286_FITS,
    ISO_METRIC_FASTENERS,
    MANUFACTURING_PROCESSES,
    build_fastener_placements,
    compute_iso286_fit,
    resolve_hole_spec,
    run_dfm_validation,
)
from engines.cad_kernel.wizards import build_wizard_part_with_meta
from engines.fea_calculix.fea_solver import (
    run_fea_and_thermal_analysis,
    run_real_3d_fem_gmsh,
)
from engines.bom_exporter import export_bom_file
from engines.math_lab.kalman_filter import KALMAN_PRESETS, run_kalman_filter_sim
from engines.math_lab.robotics_toolbox import (
    ROBOTICS_3D_PRESETS,
    compute_fk_chain,
    compute_jacobian,
    extract_dh_from_assembly,
    plan_robotics_trajectory,
    solve_ik_dls,
    verify_robotics_firmware_cpp,
)
from engines.math_lab.solver import (
    MATH_PRESETS,
    auto_tune_pid,
    compute_bode_response,
    list_deployed_controllers,
    load_deployed_controller,
    run_math_simulation,
    save_deployed_controller,
    verify_generated_code,
)
from engines.report_exporter import (
    compare_snapshots,
    generate_html_report,
    list_snapshots,
    save_snapshot,
)
from engines.sizing_advisor.advisor import recommend_components_and_materials
from engines.pcb_eda import (
    PCB_PRESETS,
    build_pcb_from_assembly,
    compute_impedance_ipc2141,
    compute_ipc2221_trace,
    export_pcb_manufacturing_pack,
    list_footprint_catalog,
    route_pcb_2layer,
    run_pcb_erc_drc,
)
from engines.slam_sandbox.nav_policy_manager import (
    benchmark_slam_policies,
    delete_slam_policy,
    ensure_builtin_slam_policies,
    evaluate_nav_policy,
    list_slam_policies,
    load_slam_policy,
    save_slam_policy,
)
from engines.slam_sandbox.slam_engine import (
    MAP_PRESETS,
    export_slam_map,
    plan_astar_path,
    render_rgbd_depth_frame,
    run_slam_simulation,
)
from engines.rust_accel import get_rust_accel_status, rust_lidar_raycast, rust_pcb_astar
from engines.sim_mujoco.aero_tunnel import compute_wind_tunnel_analysis, solve_lbm_cfd_field
from engines.sim_mujoco.calibration import (
    calibrate_material_profile,
    compare_hil_experimental_log,
)
from engines.sim_mujoco.gazebo_exporter import (
    export_gazebo_sdf_xml,
    export_urdf_xml,
)
from engines.sim_mujoco.onnx_builder import ensure_builtin_locomotion_policies
from engines.sim_mujoco.policy_manager import (
    delete_uploaded_policy,
    list_uploaded_policies,
    load_policy_meta,
    save_uploaded_policy,
)
from engines.sim_mujoco.simulator import (
    LiveMuJoCoSession,
    run_domain_randomization_sweep,
    run_mujoco_simulation,
    run_native_mjcf_simulation,
    run_native_orion_simulation,
    scene_items_to_sim_assembly,
)
from engines.slicer_bridge.slicer import estimate_or_slice_part

MATERIALS_FILE = BASE_DIR / "library" / "materials" / "3d_print_profiles.json"
FASTENERS_FILE = BASE_DIR / "library" / "fasteners" / "fastener_catalog.json"
PARTS_DIR = BASE_DIR / "library" / "parts"
BUILTIN_TEMPLATES_DIR = BASE_DIR / "library" / "templates"
TEMPLATES_DIR = BASE_DIR / "plugins" / "templates"
WORKSPACE_DIR = BASE_DIR / "workspace"
DRAWINGS_DIR = WORKSPACE_DIR / "drawings"
DRAWING_PROJECTS_DIR = DRAWINGS_DIR / "projects"
DRAWING_PARTS_DIR = DRAWINGS_DIR / "parts"
IMPORTED_TEMPLATES_DIR = WORKSPACE_DIR / "imported_templates"
LEGACY_PROJECTS_DIR = WORKSPACE_DIR / "projects"
SNAPSHOTS_DIR = WORKSPACE_DIR / "snapshots"
REPORTS_DIR = WORKSPACE_DIR / "reports"
EXPORTS_DIR = WORKSPACE_DIR / "exports"
CACHE_DIR = WORKSPACE_DIR / ".cache"
AI_CONFIG_FILE = WORKSPACE_DIR / ".ai_config.json"
CONTROLLERS_DIR = WORKSPACE_DIR / "controllers"
CONTROLLERS_DIR.mkdir(parents=True, exist_ok=True)
MAPS_DIR = WORKSPACE_DIR / "maps"
MAPS_DIR.mkdir(parents=True, exist_ok=True)
POLICIES_DIR = WORKSPACE_DIR / "policies"
POLICIES_DIR.mkdir(parents=True, exist_ok=True)
BUILTIN_POLICIES_DIR = BASE_DIR / "library" / "policies"
BUILTIN_POLICIES_DIR.mkdir(parents=True, exist_ok=True)
SLAM_POLICIES_DIR = WORKSPACE_DIR / "slam_policies"
SLAM_POLICIES_DIR.mkdir(parents=True, exist_ok=True)
BUILTIN_SLAM_POLICIES_DIR = BASE_DIR / "library" / "slam_policies"
BUILTIN_SLAM_POLICIES_DIR.mkdir(parents=True, exist_ok=True)
try:
    ensure_builtin_locomotion_policies(BUILTIN_POLICIES_DIR)
    ensure_builtin_slam_policies(BUILTIN_SLAM_POLICIES_DIR)
except Exception as _exc:
    print(f"[WARN] Could not initialize built-in ONNX locomotion/SLAM policies: {_exc}")

for _d in (DRAWING_PROJECTS_DIR, DRAWING_PARTS_DIR, IMPORTED_TEMPLATES_DIR, BUILTIN_TEMPLATES_DIR):
    _d.mkdir(parents=True, exist_ok=True)

cache = ContentAddressableCache(cache_dir=CACHE_DIR, max_memory_entries=128)

app = FastAPI(title="RoboCAD Studio Engineering Sidecar", version="5.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:1420",
        "http://localhost:1420",
        "http://127.0.0.1:18472",
        "http://localhost:18472",
        "http://tauri.localhost",
        "https://tauri.localhost",
        "tauri://localhost",
    ],
    allow_origin_regex=r"^(https?://(127\.0\.0\.1|localhost|tauri\.localhost)(:\d+)?|tauri://localhost)$",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def local_session_token_guard(request: Request, call_next):
    expected = os.environ.get("ROBOCAD_SESSION_TOKEN", "").strip()
    if expected and request.url.path.startswith("/api/") and request.method != "OPTIONS":
        provided = (
            request.headers.get("X-RoboCAD-Token", "").strip()
            or request.cookies.get("robocad_session", "").strip()
        )
        if provided != expected:
            return Response(
                content=json.dumps({"detail": "Thiếu hoặc sai X-RoboCAD-Token."}),
                status_code=401,
                media_type="application/json",
            )
    return await call_next(request)


def _load_materials() -> dict[str, Any]:
    return json.loads(MATERIALS_FILE.read_text(encoding="utf-8"))


# ---------- Request Models ----------


class PlateParams(BaseModel):
    length: float = 100.0
    width: float = 60.0
    thickness: float = 4.0
    hole_diameter: float = 3.2
    material_id: str = "PLA_Standard"
    infill: float = 0.4
    apply_tolerance: bool = False
    orientation: str = "XY"


class WizardRequest(BaseModel):
    wizard_type: str = "plate"
    params: dict[str, Any] = Field(default_factory=dict)
    material_id: str = "PLA_Standard"
    infill: float = 0.4
    apply_tolerance: bool = True
    orientation: str = "XY"
    # Tab 1 v3.0 Manufacturing & ISO Fastener options
    process: str = "3d_print_fdm"
    use_iso_holes: bool = True
    thread_size: str = "M3"
    hole_fit: str = "clearance_normal"
    kerf_mm: float = 0.15
    nozzle_mm: float = 0.4
    tool_diameter_mm: float = 3.175
    include_nut: bool = True


class ExportRequest(BaseModel):
    wizard_type: str = "plate"
    params: dict[str, Any] = Field(default_factory=dict)
    material_id: str = "PLA_Standard"
    format: str = "stl"
    apply_tolerance: bool = True
    orientation: str = "XY"
    filename: str = "robocad_part"
    process: str = "3d_print_fdm"
    use_iso_holes: bool = True
    thread_size: str = "M3"
    hole_fit: str = "clearance_normal"
    kerf_mm: float = 0.15


class CustomCadModelRequest(BaseModel):
    sketches: list[dict[str, Any]] = Field(default_factory=list)
    features: list[dict[str, Any]] = Field(default_factory=list)
    material_id: str = "PLA_Standard"
    infill: float = 0.4
    process: str = "3d_print_fdm"
    orientation: str = "XY"
    apply_tolerance: bool = True
    kerf_mm: float = 0.15
    nozzle_mm: float = 0.4
    tool_diameter_mm: float = 3.175
    include_nut: bool = True


class CustomCadExportRequest(CustomCadModelRequest):
    format: str = "stl"
    filename: str = "custom_cad_part"


class BomExportRequest(BaseModel):
    filename: str = "robocad_bom"
    format: str = "xlsx"  # "xlsx" | "csv"
    title: str = "RoboCAD Studio — Bill of Materials (BOM)"
    parts: list[dict[str, Any]] = Field(default_factory=list)
    assembly_items: list[dict[str, Any]] = Field(default_factory=list)
    fasteners: list[dict[str, Any]] = Field(default_factory=list)


class MeshCollisionRequest(BaseModel):
    items: list[dict[str, Any]] = Field(default_factory=list)
    tolerance_mm: float = 0.25


class AssemblyExport3DRequest(BaseModel):
    items: list[dict[str, Any]] = Field(default_factory=list)
    filename: str = "robocad_assembly"
    format: str = "glb"


class DomainSweepRequest(BaseModel):
    template_id: str | None = None
    scene_items: list[dict[str, Any]] | None = None
    controller: str | None = None
    policy_id: str | None = None
    policy_config: dict[str, Any] | None = None
    hazards: list[dict[str, Any]] = Field(default_factory=list)
    impact_material_id: str = "PETG_Tough"
    shell_wall_mm: float = 2.5
    wind_mps: list[float] | None = None
    drag_coeff: float = 0.85
    custom_controller_id: str | None = None
    duration_s: float = 1.0


class CustomCadFeaRequest(BaseModel):
    sketches: list[dict[str, Any]] = Field(default_factory=list)
    features: list[dict[str, Any]] = Field(default_factory=list)
    material_id: str = "PETG_Tough"
    infill: float = 0.4
    print_orientation: str = "XY"
    joint_force_n: float = 20.0
    shock_force_n: float = 0.0
    surface_pressure_mpa: float = 0.0
    include_gravity: bool = True
    heat_load_w: float = 2.5
    ambient_temp_c: float = 25.0
    load_cycles_target: int = 100000
    target_face_id: int | None = None
    fixed_face_id: int | None = None


class AssemblyAnalyzeRequest(BaseModel):
    assembly: dict[str, Any]


class PcbStandoffRequest(BaseModel):
    part_id: str = "esp32_devkit_v1"
    base_z_mm: float = 0.0
    standoff_height_mm: float = 6.0
    material_id: str = "PLA_Standard"


class SimulationRequest(BaseModel):
    template_id: str | None = None
    assembly: dict[str, Any] | None = None
    scene_items: list[dict[str, Any]] | None = None
    controller: str | None = None
    duration_s: float = 2.0
    gravity_z: float = -9.81
    surface_friction: float = 0.85
    air_density: float = 1.225
    drop_height_m: float = 0.0
    onnx_model_path: str | None = None
    weight_config: dict[str, Any] | None = None
    actuator_config: dict[str, Any] | None = None
    sensor_config: dict[str, Any] | None = None
    control_config: dict[str, Any] | None = None
    custom_controller_id: str | None = None
    custom_controller: dict[str, Any] | None = None
    policy_id: str | None = None
    policy_config: dict[str, Any] | None = None
    hazards: list[dict[str, Any]] = Field(default_factory=list)
    impact_material_id: str = "PETG_Tough"
    shell_wall_mm: float = 2.5
    wind_mps: list[float] | None = None
    drag_coeff: float = 0.85


class PolicyUploadRequest(BaseModel):
    filename: str
    content_base64: str
    name: str | None = None
    action_scale: float | None = None
    control_hz: float | None = None
    obs_mode: str | None = None


class ExportMjcfRequest(BaseModel):
    mjcf_xml: str
    filename: str = "robocad_sim"


class ExportGazeboRequest(BaseModel):
    format: str = "urdf"  # "urdf" | "sdf"
    filename: str = "robocad_robot"
    template_id: str | None = None
    scene_items: list[dict[str, Any]] | None = None


class MathLabSimulateRequest(BaseModel):
    name: str = "Mô hình MathLab"
    target_controller_kind: str = "custom"
    params: dict[str, float] = Field(default_factory=dict)
    states: list[dict[str, Any]] = Field(default_factory=list)
    control_expr: str = "0"
    aux_exprs: dict[str, str] = Field(default_factory=dict)
    dt_s: float = 0.002
    duration_s: float = 2.0
    primary_state: str | None = None
    ref_key: str = "ref"
    plot_y_keys: list[str] | None = None
    phase_pair: list[str] | None = None
    auto_lqr: bool = False


class MathLabDeployRequest(BaseModel):
    name: str
    target_controller_kind: str = "custom"
    params: dict[str, float] = Field(default_factory=dict)
    control_expr: str = "0"
    aux_exprs: dict[str, str] = Field(default_factory=dict)


class MathLabExportCodeRequest(BaseModel):
    code: str
    filename: str = "robocad_mathlab"
    ext: str = "m"  # "m" | "h" | "py"


class AdvisorRecommendRequest(BaseModel):
    sim_data: dict[str, Any] | None = None
    math_data: dict[str, Any] | None = None
    part_physics: dict[str, Any] | None = None
    requirements: dict[str, Any] | None = None
    fem_data: dict[str, Any] | None = None


class ImportDxfRequest(BaseModel):
    filename: str = "sketch.dxf"
    content_base64: str


class SlicerPartRequest(BaseModel):
    volume_cm3: float
    surface_area_cm2: float
    dimensions_mm: list[float]
    material_id: str = "PETG_Tough"
    infill: float = 0.4
    wall_loops: int = 3
    layer_height_mm: float = 0.2
    nozzle_mm: float = 0.4


class MathLabBodeRequest(BaseModel):
    target_controller_kind: str = "motor_pid"
    params: dict[str, float] = Field(default_factory=dict)
    states: list[dict[str, Any]] | None = None
    control_expr: str | None = None
    aux_exprs: dict[str, str] | None = None
    primary_state: str | None = None
    ref_key: str | None = None


class SlamPlanPathRequest(BaseModel):
    width_m: float = 8.0
    height_m: float = 6.0
    obstacles: list[dict[str, Any]] = Field(default_factory=list)
    start_xy: list[float]
    goal_xy: list[float]
    resolution_m: float = 0.15
    inflation_m: float = 0.22


class SlamRunRequest(BaseModel):
    preset_id: str = "office_corridor"
    width_m: float | None = None
    height_m: float | None = None
    resolution_m: float = 0.05
    obstacles: list[dict[str, Any]] | None = None
    waypoints: list[list[float]] | None = None
    scene_items: list[dict[str, Any]] | None = None
    lidar_mount_mm: list[float] | None = None
    num_rays: int = 180
    fov_deg: float = 360.0
    max_range_m: float = 6.0
    range_noise_std: float = 0.015
    odom_noise_std: float = 0.035
    slip_bias: float = 0.04
    gyro_bias_rps: float = 0.015
    robot_speed_mps: float = 0.45
    seed: int = 42
    dynamic_obstacles: list[dict[str, Any]] | None = None
    enable_dwa: bool = True


class SlamDepthFrameRequest(BaseModel):
    robot_pose: list[float]
    static_obstacles: list[dict[str, Any]] = Field(default_factory=list)
    dynamic_obstacles: list[dict[str, Any]] | None = None
    fov_h_deg: float = 87.0
    fov_v_deg: float = 58.0
    cols: int = 48
    rows: int = 18
    max_range_m: float = 6.0


class CncGcodeRequest(BaseModel):
    length_mm: float = 100.0
    width_mm: float = 60.0
    thickness_mm: float = 4.0
    holes: list[dict[str, Any]] = Field(default_factory=list)
    tool_dia_mm: float = 3.0
    flutes: int = 2
    material: str = "alu_6061"
    spindle_rpm: int | None = None
    feed_mm_min: float | None = None
    stepdown_mm: float | None = None
    include_tabs: bool = True
    part_name: str = "robocad_part"


class HilCompareRequest(BaseModel):
    sim_result: dict[str, Any] | None = None
    csv_text: str


class WindTunnelRequest(BaseModel):
    dims_mm: list[float] = Field(default_factory=lambda: [240.0, 180.0, 120.0])
    mass_kg: float = 1.8
    wind_mps: list[float] = Field(default_factory=lambda: [-10.0, 0.0, 0.0])
    robot_speed_mps: float = 0.5
    air_density: float = 1.225
    drag_coeff: float = 0.85
    lift_coeff: float = -0.15
    body_profile: str = "rover"
    run_lbm_cfd: bool = True
    cfd_resolution: str = "standard"


class KalmanSimRequest(BaseModel):
    preset_id: str = "imu_attitude_ekf"
    params: dict[str, float] | None = None
    duration_s: float | None = None
    dt_s: float | None = None
    seed: int = 42


class PcbFromAssemblyRequest(BaseModel):
    assembly_items: list[dict[str, Any]] | None = None
    preset_id: str | None = None
    board_w_mm: float | None = None
    board_h_mm: float | None = None
    copper_oz: float = 1.0
    temp_rise_c: float = 20.0


class PcbDocRequest(BaseModel):
    doc: dict[str, Any]
    filename: str = "robocad_pcb"


class PcbIpc2221Request(BaseModel):
    current_a: float = 5.0
    copper_oz: float = 1.0
    temp_rise_c: float = 20.0
    length_mm: float = 50.0
    layer: str = "external"


class SlamExportRequest(BaseModel):
    filename: str = "robocad_map"
    slam_result: dict[str, Any]


class CalibrationRequest(BaseModel):
    material_id: str
    simulated_mass_g: float | None = None
    measured_mass_g: float | None = None
    measured_slip_angle_deg: float | None = None
    measured_friction_mu: float | None = None


class FeaRequest(BaseModel):
    wizard_type: str = "plate"
    params: dict[str, Any] = Field(default_factory=dict)
    material_id: str = "PLA_Standard"
    infill: float = 0.4
    target_face_id: int | None = None
    joint_force_n: float = 20.0
    shock_force_n: float = 0.0
    surface_pressure_mpa: float = 0.02
    include_gravity: bool = True
    print_orientation: str = "XY"
    heat_load_w: float = 3.5
    ambient_temp_c: float = 25.0
    load_cycles_target: int = 100000


class SlicerRequest(BaseModel):
    wizard_type: str = "plate"
    params: dict[str, Any] = Field(default_factory=dict)
    material_id: str = "PLA_Standard"
    infill: float = 0.4
    wall_loops: int = 3
    layer_height_mm: float = 0.2
    nozzle_mm: float = 0.4
    orientation: str = "XY"


class SnapshotCreateRequest(BaseModel):
    label: str
    material_id: str = "PLA_Standard"
    wizard_type: str = "plate"
    params: dict[str, Any] = Field(default_factory=dict)
    mass_g: float = 0.0
    com_mm: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0])
    peak_torque_nm: float = 0.0
    safety_factor: float = 0.0
    max_temp_c: float = 25.0
    print_time_min: float = 0.0
    estimated_cost_usd: float = 0.0


class SnapshotCompareRequest(BaseModel):
    id_a: str
    id_b: str


class ReportRequest(BaseModel):
    title: str = "RoboCAD Studio Engineering Report"
    cad_physics: dict[str, Any] | None = None
    fea: dict[str, Any] | None = None
    simulation: dict[str, Any] | None = None
    slicer: dict[str, Any] | None = None


class AiConfigUpdateRequest(BaseModel):
    provider: str | None = None
    model: str | None = None
    base_url: str | None = None
    api_key: str | None = None
    clear_api_key: bool = False
    max_repair_attempts: int | None = None


class AiTestConnectionRequest(BaseModel):
    provider: str | None = None
    model: str | None = None
    base_url: str | None = None
    api_key: str | None = None


class AiDesignRequest(BaseModel):
    prompt: str
    mode: str = "auto"  # "auto" | "new_part" | "new_assembly" | "edit_current"
    history: list[dict[str, str]] = Field(default_factory=list)
    current_context: dict[str, Any] | None = None


class AiPipelineRequest(BaseModel):
    prompt: str
    policy_id: str | None = None
    history: list[dict[str, str]] = Field(default_factory=list)


# ---------- Helper ----------


def _generate_cached_part(
    wizard_type: str,
    params: dict[str, Any],
    material_id: str,
    infill: float,
    apply_tolerance: bool,
    orientation: str,
    process: str = "3d_print_fdm",
    use_iso_holes: bool = True,
    thread_size: str = "M3",
    hole_fit: str = "clearance_normal",
    kerf_mm: float = 0.15,
    nozzle_mm: float = 0.4,
    tool_diameter_mm: float = 3.175,
    include_nut: bool = True,
) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(material_id, materials["PLA_Standard"])
    payload = {
        "wizard_type": wizard_type,
        "params": params,
        "material_id": material_id,
        "infill": infill,
        "apply_tolerance": apply_tolerance,
        "orientation": orientation.upper(),
        "process": process,
        "use_iso_holes": use_iso_holes,
        "thread_size": thread_size,
        "hole_fit": hole_fit,
        "kerf_mm": kerf_mm,
        "nozzle_mm": nozzle_mm,
        "tool_diameter_mm": tool_diameter_mm,
        "include_nut": include_nut,
        "cal_mass": mat.get("calibration_mass_factor", 1.0),
    }

    def compute() -> dict[str, Any]:
        is_solid = mat.get("category") in ("metal_cnc", "sheet_cut") or process != "3d_print_fdm"
        hole_spec = (
            resolve_hole_spec(
                thread_size=thread_size,
                hole_fit=hole_fit,
                material=mat,
                process=process,
                apply_tolerance=apply_tolerance,
                kerf_mm=kerf_mm,
            )
            if use_iso_holes
            else None
        )
        tol = float(mat.get("tolerance_hole_mm", 0.0)) if apply_tolerance else 0.0
        raw_part, hole_locs, grip_t = build_wizard_part_with_meta(
            wizard_type=wizard_type,
            params=params,
            hole_spec=hole_spec,
            hole_tolerance_mm=tol,
        )
        oriented_part = apply_print_orientation(raw_part, orientation)
        data = export_mesh_and_physics(
            oriented_part,
            density_g_cm3=float(mat["density_g_cm3"]),
            infill=infill,
            is_solid_metal=is_solid,
            calibration_mass_factor=float(mat.get("calibration_mass_factor", 1.0)),
        )

        # Standard Fasteners placement & BOM (computed in unrotated XY frame when XY)
        fasteners = (
            build_fastener_placements(
                hole_locations=hole_locs if orientation.upper() == "XY" else [],
                hole_spec=hole_spec,
                part_thickness_mm=grip_t,
                include_nut=include_nut,
            )
            if hole_spec is not None and hole_locs
            else {"placements": [], "bom": [], "total_fastener_mass_g": 0.0}
        )

        # Automated DFM Validation
        dfm_report = run_dfm_validation(
            wizard_type=wizard_type,
            params=params,
            dimensions_mm=data["physics"]["dimensions_mm"],
            material_id=material_id,
            material=mat,
            process=process,
            hole_spec=hole_spec,
            nozzle_mm=nozzle_mm,
            kerf_mm=kerf_mm,
            tool_diameter_mm=tool_diameter_mm,
        )

        # 2D Cutting Blueprint (SVG preview + DXF mirror)
        drawing_2d = extract_2d_cutting_profile(
            raw_part,
            hole_locations=hole_locs,
            kerf_mm=kerf_mm if process == "laser_cut" else 0.0,
        )

        data["material_id"] = material_id
        data["wizard_type"] = wizard_type
        data["orientation"] = orientation.upper()
        data["process"] = process
        data["applied_tolerance_mm"] = (
            hole_spec["compensation_mm"] if hole_spec is not None else tol
        )
        data["hole_spec"] = (
            {k: v for k, v in hole_spec.items() if k != "fastener_spec"}
            if hole_spec is not None
            else None
        )
        data["fasteners"] = fasteners
        data["dfm_report"] = dfm_report
        data["drawing_2d"] = drawing_2d
        return data

    result, hit, key = cache.get_or_compute("cad_wizard_v3", payload, compute, persist=False)
    return {**result, "cache": {"hit": hit, "key": key, **cache.stats()}}


# ---------- Tab 1: Health, Standards, Materials, CAD & Wizards ----------


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ready",
        "version": "7.2.0",
        "rust_accel": get_rust_accel_status(),
        "capabilities": [
            "rust_native_accel",
            "build_model",
            "hole_wizard",
            "revolve_boss",
            "dxf_export",
            "dxf_import",
            "library_crud",
            "hardware_crud",
            "import_3d",
            "projects_crud",
            "mjcf_templates",
            "desktop_host",
            "ai_copilot",
            "sim_4block",
            "sim_force_map_3d",
            "sim_live_websocket",
            "sim_impact_hazards",
            "sim_60fps_interpolated",
            "math_lab",
            "mathlab_bode_autotune",
            "mathlab_jacobian_bode",
            "sizing_advisor",
            "slam_sandbox",
            "slam_astar_planner",
            "colab_policy_upload",
            "ai_full_pipeline",
            "gazebo_urdf_sdf_export",
            "ros2_pgm_map_export",
            "bom_excel_export",
            "mesh_collision_3d",
            "orion_native_mujoco",
            "fem_3d_gmsh",
            "fem_3d_face_bc",
            "fem_c3d10_orthotropic",
            "fem_deformed_mesh",
            "studio_pbr_viewport",
            "assembly_export_3d",
            "domain_randomization_sweep",
            "slicer_part_estimate",
        ],
        "cache": cache.stats(),
    }


# ---------- Multi-Drawing Project Storage (Tab 1 & Tab 2 Saved Drawings) ----------


class SaveProjectRequest(BaseModel):
    id: str | None = None
    name: str
    kind: str = "project"  # "project" (full multi-part) or "single_part"
    document: dict[str, Any]


def _find_saved_drawing_path(safe_id: str) -> Path | None:
    for cand in (
        DRAWING_PROJECTS_DIR / f"{safe_id}.robocad.json",
        DRAWING_PARTS_DIR / f"{safe_id}.part.robocad.json",
        DRAWING_PARTS_DIR / f"{safe_id}.robocad.json",
        LEGACY_PROJECTS_DIR / f"{safe_id}.robocad.json",
    ):
        if cand.exists():
            return cand
    return None


@app.get("/api/projects")
def list_saved_projects() -> dict[str, Any]:
    DRAWING_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    DRAWING_PARTS_DIR.mkdir(parents=True, exist_ok=True)
    items: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    scan_roots = [
        (DRAWING_PROJECTS_DIR, "workspace/drawings/projects", "project"),
        (DRAWING_PARTS_DIR, "workspace/drawings/parts", "single_part"),
        (LEGACY_PROJECTS_DIR, "workspace/projects", "project"),
    ]
    all_files: list[tuple[Path, str, str]] = []
    for root, rel_folder, default_kind in scan_roots:
        if not root.is_dir():
            continue
        for p in root.glob("*.robocad.json"):
            all_files.append((p, rel_folder, default_kind))

    all_files.sort(key=lambda tup: tup[0].stat().st_mtime, reverse=True)
    for path, rel_folder, default_kind in all_files:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            pid = (
                path.name.replace(".part.robocad.json", "").replace(".robocad.json", "")
            )
            if pid in seen_ids:
                continue
            seen_ids.add(pid)
            parts_list = data.get("parts") or []
            asm_list = data.get("assemblyItems") or []
            tb = data.get("titleBlock") or {}
            items.append(
                {
                    "id": pid,
                    "name": data.get("project_name") or tb.get("drawingTitle") or path.stem,
                    "drawing_code": tb.get("drawingCode", ""),
                    "kind": data.get("kind", default_kind),
                    "folder": rel_folder,
                    "part_count": len(parts_list),
                    "assembly_count": len(asm_list),
                    "unit": data.get("unit", "mm"),
                    "saved_at": data.get("saved_at", ""),
                }
            )
        except (OSError, json.JSONDecodeError):
            continue
    return {
        "projects": items,
        "folders": {
            "custom_projects": "workspace/drawings/projects",
            "custom_parts": "workspace/drawings/parts",
            "builtin_templates": "library/templates",
            "imported_templates": "workspace/imported_templates",
        },
    }


@app.post("/api/projects")
def save_project_to_disk(req: SaveProjectRequest) -> dict[str, Any]:
    import datetime
    import re

    DRAWING_PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    DRAWING_PARTS_DIR.mkdir(parents=True, exist_ok=True)
    raw_id = req.id or req.name
    safe_id = re.sub(r"[^a-zA-Z0-9_-]+", "_", raw_id.strip()).strip("_").lower()
    if not safe_id:
        safe_id = f"drawing_{int(datetime.datetime.now().timestamp())}"

    saved_at = datetime.datetime.now().isoformat(timespec="seconds")
    payload = {
        **req.document,
        "format": "robocad-studio-project",
        "version": "3.6",
        "project_id": safe_id,
        "project_name": req.name.strip() or safe_id,
        "kind": req.kind,
        "saved_at": saved_at,
    }
    if req.kind == "single_part":
        out_path = DRAWING_PARTS_DIR / f"{safe_id}.part.robocad.json"
        rel_folder = "workspace/drawings/parts"
    else:
        out_path = DRAWING_PROJECTS_DIR / f"{safe_id}.robocad.json"
        rel_folder = "workspace/drawings/projects"

    out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    return {
        "id": safe_id,
        "name": payload["project_name"],
        "kind": req.kind,
        "folder": rel_folder,
        "saved_at": saved_at,
        "path": str(out_path),
    }


@app.get("/api/projects/{project_id}")
def load_project_from_disk(project_id: str) -> dict[str, Any]:
    safe_id = "".join(ch for ch in project_id if ch.isalnum() or ch in ("_", "-"))
    path = _find_saved_drawing_path(safe_id)
    if path is None:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy bản vẽ: {project_id}")
    return json.loads(path.read_text(encoding="utf-8"))


@app.delete("/api/projects/{project_id}")
def delete_project_from_disk(project_id: str) -> dict[str, Any]:
    safe_id = "".join(ch for ch in project_id if ch.isalnum() or ch in ("_", "-"))
    path = _find_saved_drawing_path(safe_id)
    if path is None:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy bản vẽ: {project_id}")
    path.unlink()
    return {"deleted": safe_id}


@app.get("/api/materials")
def get_materials() -> dict[str, Any]:
    return _load_materials()


@app.post("/api/library/materials/{material_id}")
def save_material_profile_api(material_id: str, profile: dict[str, Any]) -> dict[str, Any]:
    try:
        saved = upsert_material_profile(MATERIALS_FILE, material_id, profile)
        cache.clear()
        return {"id": material_id, "profile": saved}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.delete("/api/library/materials/{material_id}")
def delete_material_profile_api(material_id: str) -> dict[str, Any]:
    ok = delete_material_profile(MATERIALS_FILE, material_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Không thể xóa vật liệu này")
    cache.clear()
    return {"deleted": material_id}


@app.get("/api/library/fasteners")
def get_fasteners_library() -> dict[str, Any]:
    return {"items": load_fastener_catalog(FASTENERS_FILE)}


@app.post("/api/library/fasteners")
def upsert_fastener_api(item: dict[str, Any]) -> dict[str, Any]:
    try:
        saved = upsert_fastener_item(FASTENERS_FILE, item)
        cache.clear()
        return {"item": saved}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.delete("/api/library/fasteners/{item_id}")
def delete_fastener_api(item_id: str) -> dict[str, Any]:
    ok = delete_fastener_item(FASTENERS_FILE, item_id)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy phụ kiện: {item_id}")
    cache.clear()
    return {"deleted": item_id}


@app.get("/api/library/fasteners/{item_id}/mesh")
def get_fastener_mesh_api(item_id: str) -> dict[str, Any]:
    items = load_fastener_catalog(FASTENERS_FILE)
    found = next((it for it in items if it.get("id") == item_id), None)
    if found is None:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy phụ kiện: {item_id}")

    def compute() -> dict[str, Any]:
        shape = build_library_accessory_shape(found)
        mesh = export_mesh_and_physics(shape, density_g_cm3=7.8, is_solid_metal=True)
        mesh["physics"]["mass_kg"] = round(float(found.get("mass_g", 1.0)) / 1000.0, 6)
        mesh["item"] = found
        return mesh

    result, hit, key = cache.get_or_compute("lib_accessory_mesh", found, compute, persist=False)
    return {**result, "cache": {"hit": hit, "key": key}}


@app.get("/api/cad/standards")
def get_cad_standards() -> dict[str, Any]:
    return {
        "iso_metric_fasteners": ISO_METRIC_FASTENERS,
        "manufacturing_processes": MANUFACTURING_PROCESSES,
        "hole_fits": [
            {"id": "clearance_close", "label": "Clearance (Close Fit)"},
            {"id": "clearance_normal", "label": "Clearance (Normal Fit)"},
            {"id": "clearance_loose", "label": "Clearance (Loose Fit)"},
            {"id": "tap_pilot", "label": "Tap Pilot Hole (Threaded)"},
            {"id": "heat_set_insert", "label": "Brass Heat-Set Insert (3D Print)"},
            {"id": "counterbore", "label": "SHCS Counterbore (Flush Head)"},
            {"id": "countersink", "label": "Countersink 90 deg"},
        ],
    }


@app.post("/api/cad/generate-plate")
def generate_plate(params: PlateParams) -> dict[str, Any]:
    return _generate_cached_part(
        wizard_type="plate",
        params={
            "length": params.length,
            "width": params.width,
            "thickness": params.thickness,
            "hole_diameter": params.hole_diameter,
        },
        material_id=params.material_id,
        infill=params.infill,
        apply_tolerance=params.apply_tolerance,
        orientation=params.orientation,
        use_iso_holes=False,
    )


@app.post("/api/cad/wizard")
def generate_wizard(req: WizardRequest) -> dict[str, Any]:
    try:
        return _generate_cached_part(
            wizard_type=req.wizard_type,
            params=req.params,
            material_id=req.material_id,
            infill=req.infill,
            apply_tolerance=req.apply_tolerance,
            orientation=req.orientation,
            process=req.process,
            use_iso_holes=req.use_iso_holes,
            thread_size=req.thread_size,
            hole_fit=req.hole_fit,
            kerf_mm=req.kerf_mm,
            nozzle_mm=req.nozzle_mm,
            tool_diameter_mm=req.tool_diameter_mm,
            include_nut=req.include_nut,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/cad/wizard/binary")
def generate_wizard_binary(req: WizardRequest) -> Response:
    data = _generate_cached_part(
        wizard_type=req.wizard_type,
        params=req.params,
        material_id=req.material_id,
        infill=req.infill,
        apply_tolerance=req.apply_tolerance,
        orientation=req.orientation,
        process=req.process,
        use_iso_holes=req.use_iso_holes,
        thread_size=req.thread_size,
        hole_fit=req.hole_fit,
        kerf_mm=req.kerf_mm,
    )
    binary_buf = pack_mesh_binary(data)
    return Response(content=binary_buf, media_type="application/octet-stream")


@app.post("/api/cad/export")
def export_cad_part(req: ExportRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    hole_spec = (
        resolve_hole_spec(
            thread_size=req.thread_size,
            hole_fit=req.hole_fit,
            material=mat,
            process=req.process,
            apply_tolerance=req.apply_tolerance,
            kerf_mm=req.kerf_mm,
        )
        if req.use_iso_holes
        else None
    )
    tol = float(mat.get("tolerance_hole_mm", 0.0)) if req.apply_tolerance else 0.0
    part, hole_locs, _ = build_wizard_part_with_meta(
        wizard_type=req.wizard_type,
        params=req.params,
        hole_spec=hole_spec,
        hole_tolerance_mm=tol,
    )
    fmt = req.format.lower().lstrip(".")
    safe_name = "".join(ch for ch in req.filename if ch.isalnum() or ch in ("_", "-")) or "part"
    out_path = EXPORTS_DIR / f"{safe_name}_{req.orientation.upper()}.{fmt}"
    export_part_file(
        part,
        out_path,
        fmt=fmt,
        orientation="XY" if fmt == "dxf" else req.orientation,
        hole_locations=hole_locs,
        kerf_mm=req.kerf_mm if req.process == "laser_cut" else 0.0,
    )
    return {
        "status": "exported",
        "format": fmt,
        "orientation": "XY" if fmt == "dxf" else req.orientation.upper(),
        "applied_tolerance_mm": hole_spec["compensation_mm"] if hole_spec else tol,
        "path": str(out_path),
        "size_bytes": out_path.stat().st_size,
    }


def _build_fasteners_for_custom_holes(
    iso_hole_records: list[dict[str, Any]],
    include_nut: bool,
) -> dict[str, Any]:
    """Group custom-placed ISO holes by (thread_size, hole_fit, thickness) into placements & BOM."""
    if not iso_hole_records:
        return {"placements": [], "bom": [], "total_fastener_mass_g": 0.0}

    grouped: dict[tuple[str, str, float], list[dict[str, Any]]] = {}
    for rec in iso_hole_records:
        hs = rec["hole_spec"]
        key = (hs["thread_size"], hs["hole_fit"], round(float(rec.get("thickness_mm", 4.0)), 2))
        grouped.setdefault(key, []).append(rec)

    all_placements: list[dict[str, Any]] = []
    bom_by_std: dict[str, dict[str, Any]] = {}
    idx_offset = 0

    for (_, _, thick), recs in grouped.items():
        bundle = build_fastener_placements(
            hole_locations=recs,
            hole_spec=recs[0]["hole_spec"],
            part_thickness_mm=thick,
            include_nut=include_nut,
        )
        for p in bundle["placements"]:
            p["id"] = f"{p['id']}_{idx_offset}"
            all_placements.append(p)
        idx_offset += 1
        for item in bundle["bom"]:
            existing = bom_by_std.get(item["standard"])
            if existing:
                existing["qty"] += item["qty"]
                existing["total_mass_g"] = round(existing["total_mass_g"] + item["total_mass_g"], 2)
            else:
                bom_by_std[item["standard"]] = dict(item)

    bom_list = list(bom_by_std.values())
    total_mass = round(sum(i["total_mass_g"] for i in bom_list), 2)
    return {
        "placements": all_placements,
        "bom": bom_list,
        "total_fastener_mass_g": total_mass,
    }


@app.post("/api/cad/build-model")
def build_custom_cad_model(req: CustomCadModelRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    payload = {
        **req.model_dump(),
        "cal_mass": mat.get("calibration_mass_factor", 1.0),
    }

    def compute() -> dict[str, Any]:
        is_solid = mat.get("category") in ("metal_cnc", "sheet_cut") or req.process != "3d_print_fdm"
        raw_part, iso_holes, primary_t, feature_log, bodies_metadata = evaluate_feature_tree_with_bodies(
            sketches=req.sketches,
            features=req.features,
            material=mat,
            process=req.process,
            apply_tolerance=req.apply_tolerance,
            kerf_mm=req.kerf_mm,
        )
        if raw_part is None:
            return {
                "empty": True,
                "vertices": [],
                "indices": [],
                "face_ranges": [],
                "face_metadata": [],
                "edge_metadata": [],
                "physics": None,
                "material_id": req.material_id,
                "wizard_type": "custom_cad",
                "orientation": req.orientation.upper(),
                "process": req.process,
                "hole_spec": None,
                "drilled_holes": [],
                "fasteners": {"placements": [], "bom": [], "total_fastener_mass_g": 0.0},
                "dfm_report": None,
                "drawing_2d": None,
                "feature_log": feature_log,
            }

        oriented = apply_print_orientation(raw_part, req.orientation)
        data = export_mesh_and_physics(
            oriented,
            density_g_cm3=float(mat["density_g_cm3"]),
            infill=req.infill,
            is_solid_metal=is_solid,
            calibration_mass_factor=float(mat.get("calibration_mass_factor", 1.0)),
        )
        # Map displayed face center/normal back to unrotated CAD coordinates so Sketch-on-Face
        # ALWAYS lands on the exact clicked face even when print orientation is XZ or YZ!
        orient_u = req.orientation.upper()
        for fm in data.get("face_metadata", []):
            cx, cy, cz = fm["center_mm"]
            nx, ny, nz = fm["normal"]
            if orient_u == "XZ":
                # Inverse of rotate(Axis.X, +90) is rotate(Axis.X, -90): (x, y, z) -> (x, z, -y)
                fm["cad_center_mm"] = [round(cx, 3), round(cz, 3), round(-cy, 3)]
                fm["cad_normal"] = [round(nx, 4), round(nz, 4), round(-ny, 4)]
            elif orient_u == "YZ":
                # Inverse of rotate(Axis.Y, +90) is rotate(Axis.Y, -90): (x, y, z) -> (-z, y, x)
                fm["cad_center_mm"] = [round(-cz, 3), round(cy, 3), round(cx, 3)]
                fm["cad_normal"] = [round(-nz, 4), round(ny, 4), round(nx, 4)]
            else:
                fm["cad_center_mm"] = [cx, cy, cz]
                fm["cad_normal"] = [nx, ny, nz]
        fasteners = (
            _build_fasteners_for_custom_holes(iso_holes, include_nut=req.include_nut)
            if req.orientation.upper() == "XY"
            else {"placements": [], "bom": [], "total_fastener_mass_g": 0.0}
        )
        first_hole_spec = iso_holes[0]["hole_spec"] if iso_holes else None
        dfm_report = run_dfm_validation(
            wizard_type="custom_cad",
            params={"thickness": primary_t},
            dimensions_mm=data["physics"]["dimensions_mm"],
            material_id=req.material_id,
            material=mat,
            process=req.process,
            hole_spec=first_hole_spec,
            nozzle_mm=req.nozzle_mm,
            kerf_mm=req.kerf_mm,
            tool_diameter_mm=req.tool_diameter_mm,
        )
        drawing_2d = extract_2d_cutting_profile(
            raw_part,
            hole_locations=iso_holes,
            kerf_mm=req.kerf_mm if req.process == "laser_cut" else 0.0,
        )
        data["empty"] = False
        data["material_id"] = req.material_id
        data["wizard_type"] = "custom_cad"
        data["orientation"] = req.orientation.upper()
        data["process"] = req.process
        data["hole_spec"] = (
            {k: v for k, v in first_hole_spec.items() if k != "fastener_spec"}
            if first_hole_spec
            else None
        )
        data["drilled_holes"] = [
            {
                "pos_mm": h["pos_mm"],
                "normal": h["normal"],
                "diameter_mm": h["diameter_mm"],
                "thickness_mm": h.get("thickness_mm", primary_t),
                "thread_size": h["hole_spec"]["thread_size"],
                "hole_fit": h["hole_spec"]["hole_fit"],
            }
            for h in iso_holes
        ]
        data["fasteners"] = fasteners
        data["dfm_report"] = dfm_report
        data["drawing_2d"] = drawing_2d
        data["feature_log"] = feature_log
        data["bodies_metadata"] = bodies_metadata
        return data

    result, hit, key = cache.get_or_compute("custom_cad_v3", payload, compute, persist=False)
    return {**result, "cache": {"hit": hit, "key": key, **cache.stats()}}


class SketchBooleanRequest(BaseModel):
    entities: list[dict[str, Any]]
    operation: str = "union"
    target_ids: list[str] | None = None
    click_point: list[float] | None = None
    material_id: str = "PLA_Standard"
    process: str = "3d_print_fdm"
    apply_tolerance: bool = True
    kerf_mm: float = 0.15


@app.post("/api/cad/sketch-boolean")
def api_sketch_boolean(req: SketchBooleanRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    try:
        return run_sketch_boolean(
            entities=req.entities,
            operation=req.operation,
            target_ids=req.target_ids,
            click_point=req.click_point,
            material=mat,
            process=req.process,
            apply_tolerance=req.apply_tolerance,
            kerf_mm=req.kerf_mm,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý Boolean 2D OpenCascade: {exc}") from exc


class SketchTopologyRequest(BaseModel):
    entities: list[dict[str, Any]]
    material_id: str = "PLA_Standard"
    process: str = "3d_print_fdm"
    apply_tolerance: bool = True
    kerf_mm: float = 0.15


class SketchPointOpRequest(BaseModel):
    entities: list[dict[str, Any]]
    click_point: list[float]
    tol_mm: float | None = None
    material_id: str = "PLA_Standard"
    process: str = "3d_print_fdm"
    apply_tolerance: bool = True
    kerf_mm: float = 0.15


class SketchRegionsApplyRequest(BaseModel):
    entities: list[dict[str, Any]]
    region_ids: list[str]
    mode: str = "keep"
    material_id: str = "PLA_Standard"
    process: str = "3d_print_fdm"
    apply_tolerance: bool = True
    kerf_mm: float = 0.15


class ProjectFaceRequest(BaseModel):
    sketches: list[dict[str, Any]]
    features: list[dict[str, Any]]
    face_id: int
    origin: list[float]
    normal: list[float]
    material_id: str = "PLA_Standard"
    process: str = "3d_print_fdm"
    apply_tolerance: bool = True
    kerf_mm: float = 0.15


@app.post("/api/cad/sketch-topology")
def api_sketch_topology(req: SketchTopologyRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    try:
        return analyze_sketch_topology(
            entities=req.entities,
            material=mat,
            process=req.process,
            apply_tolerance=req.apply_tolerance,
            kerf_mm=req.kerf_mm,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi phân tích topology 2D: {exc}") from exc


@app.post("/api/cad/sketch-trim-segment")
def api_sketch_trim_segment(req: SketchPointOpRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    try:
        return trim_segment_at_point(
            entities=req.entities,
            click_point=req.click_point,
            tol_mm=req.tol_mm if req.tol_mm is not None else 6.0,
            material=mat,
            process=req.process,
            apply_tolerance=req.apply_tolerance,
            kerf_mm=req.kerf_mm,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi Power-Trim 2D: {exc}") from exc


@app.post("/api/cad/sketch-extend")
def api_sketch_extend(req: SketchPointOpRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    try:
        return extend_line_at_point(
            entities=req.entities,
            click_point=req.click_point,
            tol_mm=req.tol_mm if req.tol_mm is not None else 15.0,
            material=mat,
            process=req.process,
            apply_tolerance=req.apply_tolerance,
            kerf_mm=req.kerf_mm,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi Extend 2D: {exc}") from exc


@app.post("/api/cad/sketch-regions-apply")
def api_sketch_regions_apply(req: SketchRegionsApplyRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    try:
        return apply_sketch_regions(
            entities=req.entities,
            region_ids=req.region_ids,
            mode=req.mode,
            material=mat,
            process=req.process,
            apply_tolerance=req.apply_tolerance,
            kerf_mm=req.kerf_mm,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi chọn/xóa vùng kín 2D: {exc}") from exc


@app.post("/api/cad/project-face")
def api_project_face(req: ProjectFaceRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    try:
        raw_part, _, _, _ = evaluate_feature_tree(
            sketches=req.sketches,
            features=req.features,
            material=mat,
            process=req.process,
            apply_tolerance=req.apply_tolerance,
            kerf_mm=req.kerf_mm,
        )
        if raw_part is None:
            raise ValueError("Chưa có khối 3D nào để chiếu cạnh (Convert Entities).")
        return project_face_to_sketch(raw_part, req.face_id, req.origin, req.normal)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi Convert Entities: {exc}") from exc


@app.post("/api/cad/export-model")
def export_custom_cad_model(req: CustomCadExportRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    raw_part, iso_holes, _, _ = evaluate_feature_tree(
        sketches=req.sketches,
        features=req.features,
        material=mat,
        process=req.process,
        apply_tolerance=req.apply_tolerance,
        kerf_mm=req.kerf_mm,
    )
    if raw_part is None:
        raise HTTPException(status_code=400, detail="Chưa có khối 3D nào để xuất file")
    fmt = req.format.lower().lstrip(".")
    safe_name = "".join(ch for ch in req.filename if ch.isalnum() or ch in ("_", "-")) or "custom_part"
    out_path = EXPORTS_DIR / f"{safe_name}_{req.orientation.upper()}.{fmt}"
    export_part_file(
        raw_part,
        out_path,
        fmt=fmt,
        orientation="XY" if fmt == "dxf" else req.orientation,
        hole_locations=iso_holes,
        kerf_mm=req.kerf_mm if req.process == "laser_cut" else 0.0,
    )
    return {
        "status": "exported",
        "format": fmt,
        "orientation": "XY" if fmt == "dxf" else req.orientation.upper(),
        "path": str(out_path),
        "size_bytes": out_path.stat().st_size,
    }


# ---------- Tab 2: Smart Hardware Registry, Assembly & Templates ----------


@app.get("/api/registry/parts")
def list_registry_parts() -> dict[str, Any]:
    return {"parts": list(load_hardware_registry(PARTS_DIR).values())}


@app.post("/api/registry/parts")
def upsert_registry_part(part: dict[str, Any]) -> dict[str, Any]:
    part_id = str(part.get("id", "")).strip().replace(" ", "_")
    if not part_id:
        raise HTTPException(status_code=400, detail="Mã linh kiện (id) không được để trống")
    normalized = {
        "id": part_id,
        "name": str(part.get("name", part_id)),
        "category": str(part.get("category", "board")),
        "step_file": str(part.get("step_file", f"{part_id}.step")),
        "unit_price_usd": float(part.get("unit_price_usd", 5.0)),
        "dimensions_mm": {
            "length": float(part.get("dimensions_mm", {}).get("length", 50.0)),
            "width": float(part.get("dimensions_mm", {}).get("width", 30.0)),
            "height": float(part.get("dimensions_mm", {}).get("height", 14.0)),
        },
        "physics": {
            "mass_kg": float(part.get("physics", {}).get("mass_kg", 0.02)),
            "com_mm": list(part.get("physics", {}).get("com_mm", [0.0, 0.0, 0.0])),
        },
        "electrical_thermal": part.get("electrical_thermal", {"heat_dissipation_w": 1.0}),
        "mate_connectors": part.get("mate_connectors", []),
    }
    out_path = PARTS_DIR / f"{part_id}.part.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(normalized, indent=2, ensure_ascii=False), encoding="utf-8")
    # Remove cached STEP if dimensions changed so it regenerates cleanly
    step_p = PARTS_DIR / "step" / normalized["step_file"]
    if step_p.exists():
        try:
            step_p.unlink()
        except OSError:
            pass
    cache.clear()
    return {"part": normalized}


@app.delete("/api/registry/parts/{part_id}")
def delete_registry_part(part_id: str) -> dict[str, Any]:
    path = PARTS_DIR / f"{part_id}.part.json"
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Không tìm thấy linh kiện: {part_id}")
    path.unlink()
    cache.clear()
    return {"deleted": part_id}


class ExternalCadImportRequest(BaseModel):
    filename: str
    content_base64: str
    name: str = ""
    category: str = "board"
    mass_g: float = 25.0
    heat_w: float = 0.0
    unit_price_usd: float = 0.0
    datasheet_source: str = "Nhập từ file CAD 3D (.STEP/.STL)"


@app.post("/api/registry/parts/import-3d")
def import_registry_part_3d(req: ExternalCadImportRequest) -> dict[str, Any]:
    try:
        res = import_external_cad_part(
            parts_dir=PARTS_DIR,
            filename=req.filename,
            content_base64=req.content_base64,
            name=req.name,
            category=req.category,
            mass_g=req.mass_g,
            heat_w=req.heat_w,
            unit_price_usd=req.unit_price_usd,
            datasheet_source=req.datasheet_source,
        )
        cache.clear()
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


class ExternalCadUrlImportRequest(BaseModel):
    url: str
    name: str = ""
    category: str = "board"
    mass_g: float = 25.0
    heat_w: float = 0.0
    unit_price_usd: float = 0.0


@app.post("/api/registry/parts/import-url")
def import_registry_part_from_url(req: ExternalCadUrlImportRequest) -> dict[str, Any]:
    import base64
    from urllib.parse import urlparse
    import urllib.request

    url = req.url.strip()
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(status_code=400, detail="URL phải bắt đầu bằng http:// hoặc https://")
    filename = Path(parsed.path).name or "downloaded_part.step"
    if Path(filename).suffix.lower() not in (".step", ".stp", ".stl"):
        raise HTTPException(status_code=400, detail="Link phải trỏ trực tiếp tới file .step, .stp hoặc .stl")
    try:
        req_obj = urllib.request.Request(url, headers={"User-Agent": "RoboCAD-Studio/3.4"})
        with urllib.request.urlopen(req_obj, timeout=20) as resp:
            raw = resp.read()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Không tải được file từ URL: {exc}") from exc

    try:
        res = import_external_cad_part(
            parts_dir=PARTS_DIR,
            filename=filename,
            content_base64=base64.b64encode(raw).decode("ascii"),
            name=req.name or Path(filename).stem,
            category=req.category,
            mass_g=req.mass_g,
            heat_w=req.heat_w,
            unit_price_usd=req.unit_price_usd,
            datasheet_source=f"Tải từ URL: {url}",
        )
        cache.clear()
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/registry/parts/{part_id}/mesh")
def get_registry_part_mesh(part_id: str) -> dict[str, Any]:
    registry = load_hardware_registry(PARTS_DIR)
    if part_id not in registry:
        raise HTTPException(status_code=404, detail=f"Hardware part not found: {part_id}")
    result, hit, key = cache.get_or_compute(
        "hw_mesh",
        {"part_id": part_id},
        lambda: get_hardware_part_preview(registry[part_id], PARTS_DIR),
    )
    return {**result, "cache": {"hit": hit, "key": key}}


@app.get("/api/templates")
def list_templates() -> dict[str, Any]:
    templates = load_robot_templates(TEMPLATES_DIR)
    return {"templates": list(templates.values())}


@app.get("/api/templates/catalog")
def get_mjcf_templates_catalog() -> dict[str, Any]:
    return {
        "templates": discover_mjcf_templates(BUILTIN_TEMPLATES_DIR, IMPORTED_TEMPLATES_DIR),
        "folders": {
            "builtin_templates": "library/templates",
            "imported_templates": "workspace/imported_templates",
            "custom_projects": "workspace/drawings/projects",
            "custom_parts": "workspace/drawings/parts",
        },
    }


class ImportTemplateZipRequest(BaseModel):
    filename: str
    content_base64: str
    name: str | None = None
    source_url: str = ""


@app.post("/api/templates/import-zip")
def post_import_mjcf_template_zip(req: ImportTemplateZipRequest) -> dict[str, Any]:
    try:
        return import_mjcf_template_zip(
            imported_dir=IMPORTED_TEMPLATES_DIR,
            filename=req.filename,
            content_base64=req.content_base64,
            name=req.name,
            source_url=req.source_url,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi nhập gói template ZIP: {exc}") from exc


@app.delete("/api/templates/imported/{template_id}")
def delete_imported_mjcf_template(template_id: str) -> dict[str, Any]:
    import shutil

    safe_id = "".join(ch for ch in template_id if ch.isalnum() or ch in ("_", "-"))
    target = IMPORTED_TEMPLATES_DIR / safe_id
    if not target.is_dir():
        raise HTTPException(status_code=404, detail=f"Không tìm thấy template đã nhập: {template_id}")
    shutil.rmtree(target)
    load_generic_mjcf_template.cache_clear()
    return {"deleted": safe_id}


@app.get("/api/templates/mjcf/{template_id}")
def get_mjcf_template_by_id(template_id: str, pose: str = "STAND") -> dict[str, Any]:
    if template_id in ("microduck_official", "microduck"):
        try:
            return load_official_microduck(str(BASE_DIR), pose=pose)
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
    safe_id = "".join(ch for ch in template_id if ch.isalnum() or ch in ("_", "-"))
    for origin, root in (("imported", IMPORTED_TEMPLATES_DIR), ("builtin", BUILTIN_TEMPLATES_DIR)):
        cand = root / safe_id
        if cand.is_dir():
            try:
                return load_generic_mjcf_template(str(cand), safe_id, origin, pose=pose)
            except Exception as exc:
                raise HTTPException(status_code=500, detail=f"Không thể nạp MJCF {template_id}: {exc}") from exc
    raise HTTPException(status_code=404, detail=f"Không tìm thấy template MJCF: {template_id}")


class SliceSectionRequest(BaseModel):
    template_id: str = "microduck_official"
    mesh_key: str
    offset_z_mm: float = 0.0
    offset_y_mm: float = 0.0
    offset_x_mm: float = 0.0


@app.post("/api/templates/slice-section")
def post_slice_template_sections(req: SliceSectionRequest) -> dict[str, Any]:
    try:
        return slice_upright_mesh_sections(
            project_root=str(BASE_DIR),
            template_id=req.template_id,
            mesh_key=req.mesh_key,
            offset_z_mm=req.offset_z_mm,
            offset_y_mm=req.offset_y_mm,
            offset_x_mm=req.offset_x_mm,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi cắt mặt cắt STL: {exc}") from exc


class Export3ViewDxfRequest(BaseModel):
    template_id: str = "microduck_official"
    mesh_key: str
    part_name: str = "Part"
    offset_z_mm: float = 0.0
    offset_y_mm: float = 0.0
    offset_x_mm: float = 0.0
    drawing_code: str = "MD-01"
    tolerance_note: str = "ISO 2768-mK"


class TechnicalDrawingMeshRequest(BaseModel):
    vertices: list[float]
    indices: list[int]


class Export3ViewMeshDxfRequest(BaseModel):
    vertices: list[float]
    indices: list[int]
    part_name: str = "Part"
    drawing_code: str = "RC-01"
    tolerance_note: str = "ISO 2768-mK"
    manual_annotations: list[dict[str, Any]] | None = None


@app.post("/api/cad/export-3view-dxf-mesh")
def post_export_3view_dxf_mesh(req: Export3ViewMeshDxfRequest) -> dict[str, Any]:
    if len(req.vertices) < 9 or len(req.indices) < 3:
        raise HTTPException(status_code=400, detail="Mesh 3D rỗng, chưa thể xuất DXF 3 hình chiếu.")
    try:
        return export_3view_production_dxf_from_mesh(
            vertices=req.vertices,
            indices=req.indices,
            part_name=req.part_name,
            out_dir=EXPORTS_DIR,
            drawing_code=req.drawing_code,
            tolerance_note=req.tolerance_note,
            manual_annotations=req.manual_annotations,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi xuất DXF 3 mặt từ khối 3D: {exc}") from exc


@app.post("/api/cad/technical-drawing")
def post_build_technical_drawing(req: TechnicalDrawingMeshRequest) -> dict[str, Any]:
    if len(req.vertices) < 9 or len(req.indices) < 3:
        raise HTTPException(status_code=400, detail="Mesh 3D rỗng, chưa thể tạo bản vẽ kỹ thuật 3 hình chiếu.")
    try:
        return build_technical_drawing_from_mesh(req.vertices, req.indices)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi tạo bản vẽ kỹ thuật: {exc}") from exc


@app.post("/api/templates/export-3view-dxf")
def post_export_3view_dxf(req: Export3ViewDxfRequest) -> dict[str, Any]:
    try:
        return export_3view_production_dxf(
            project_root=str(BASE_DIR),
            template_id=req.template_id,
            mesh_key=req.mesh_key,
            part_name=req.part_name,
            out_dir=EXPORTS_DIR,
            offset_z_mm=req.offset_z_mm,
            offset_y_mm=req.offset_y_mm,
            offset_x_mm=req.offset_x_mm,
            drawing_code=req.drawing_code,
            tolerance_note=req.tolerance_note,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi xuất DXF 3 hình chiếu: {exc}") from exc


@app.get("/api/templates/microduck-official")
def get_official_microduck_template(pose: str = "STAND") -> dict[str, Any]:
    try:
        return load_official_microduck(str(BASE_DIR), pose=pose)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Không thể nạp MJCF MicroDuck: {exc}") from exc


@app.get("/api/templates/{template_id}/analyze")
def analyze_template(template_id: str) -> dict[str, Any]:
    templates = load_robot_templates(TEMPLATES_DIR)
    if template_id not in templates:
        raise HTTPException(status_code=404, detail=f"Template not found: {template_id}")
    registry = load_hardware_registry(PARTS_DIR)
    return analyze_assembly(templates[template_id], hardware_registry=registry)


@app.post("/api/assembly/analyze")
def post_analyze_assembly(req: AssemblyAnalyzeRequest) -> dict[str, Any]:
    registry = load_hardware_registry(PARTS_DIR)
    return analyze_assembly(req.assembly, hardware_registry=registry)


class SolveMatesRequest(BaseModel):
    parts: list[dict[str, Any]]
    mates: list[dict[str, Any]]
    max_iters: int = 24


@app.post("/api/assembly/solve-mates")
def post_solve_mates(req: SolveMatesRequest) -> dict[str, Any]:
    try:
        return solve_assembly_mates(req.parts, req.mates, max_iters=req.max_iters)
    except Exception as exc:
        print(f"[ERROR] Mate solver failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi giải hệ ràng buộc Mate: {exc}") from exc


@app.post("/api/assembly/mesh-collisions")
def post_mesh_collisions(req: MeshCollisionRequest) -> dict[str, Any]:
    try:
        return check_assembly_mesh_collisions(req.items, tolerance_mm=req.tolerance_mm)
    except Exception as exc:
        print(f"[ERROR] Mesh collision check failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi kiểm tra va chạm 3D: {exc}") from exc


@app.post("/api/assembly/export-3d")
def post_export_assembly_3d(req: AssemblyExport3DRequest) -> dict[str, Any]:
    try:
        return export_assembly_3d_file(
            items=req.items,
            out_dir=EXPORTS_DIR,
            filename=req.filename,
            fmt=req.format,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[ERROR] Assembly 3D export failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi xuất cụm 3D: {exc}") from exc


@app.post("/api/bom/export")
def post_export_bom(req: BomExportRequest) -> dict[str, Any]:
    try:
        return export_bom_file(
            out_dir=EXPORTS_DIR,
            filename=req.filename,
            fmt=req.format,
            parts=req.parts,
            assembly_items=req.assembly_items,
            fasteners=req.fasteners,
            title=req.title,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[ERROR] BOM export failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi xuất BOM: {exc}") from exc


@app.post("/api/assembly/pcb-standoffs")
def post_pcb_standoffs(req: PcbStandoffRequest) -> dict[str, Any]:
    registry = load_hardware_registry(PARTS_DIR)
    if req.part_id not in registry:
        raise HTTPException(status_code=404, detail=f"PCB part not found: {req.part_id}")
    materials = _load_materials()
    tol = float(materials.get(req.material_id, {}).get("tolerance_hole_mm", 0.2))
    return generate_pcb_standoffs(
        pcb_manifest=registry[req.part_id],
        base_z_mm=req.base_z_mm,
        standoff_height_mm=req.standoff_height_mm,
        hole_tolerance_mm=tol,
    )


# ---------- Tab 3: MuJoCo Simulation & Real-to-Sim Calibration ----------


@app.get("/api/sim/policies")
def get_uploaded_policies() -> dict[str, Any]:
    return {"policies": list_uploaded_policies(POLICIES_DIR, builtin_dir=BUILTIN_POLICIES_DIR)}


@app.get("/api/sim/policies/{policy_id}/download")
def download_policy_file(policy_id: str) -> Response:
    meta = load_policy_meta(POLICIES_DIR, policy_id, builtin_dir=BUILTIN_POLICIES_DIR)
    if meta is None:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy policy: {policy_id}")
    fpath = Path(str(meta.get("path") or ""))
    if not fpath.is_file():
        raise HTTPException(status_code=404, detail=f"Thiếu file policy trên ổ đĩa: {fpath.name}")
    raw = fpath.read_bytes()
    return Response(
        content=raw,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{meta.get("filename") or fpath.name}"'},
    )


@app.post("/api/sim/policies/upload")
def post_upload_policy(req: PolicyUploadRequest) -> dict[str, Any]:
    try:
        meta = save_uploaded_policy(
            policies_dir=POLICIES_DIR,
            filename=req.filename,
            content_base64=req.content_base64,
            config={
                "name": req.name,
                "action_scale": req.action_scale,
                "control_hz": req.control_hz,
                "obs_mode": req.obs_mode,
            },
        )
        return {"status": "uploaded", "policy": meta}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[ERROR] Policy upload failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi nạp policy: {exc}") from exc


@app.delete("/api/sim/policies/{policy_id}")
def delete_policy_api(policy_id: str) -> dict[str, Any]:
    ok = delete_uploaded_policy(POLICIES_DIR, policy_id)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy policy: {policy_id}")
    return {"deleted": policy_id}


@app.post("/api/sim/run")
def run_sim(req: SimulationRequest) -> dict[str, Any]:
    registry = load_hardware_registry(PARTS_DIR)
    policy_meta = load_policy_meta(POLICIES_DIR, req.policy_id, builtin_dir=BUILTIN_POLICIES_DIR) if req.policy_id else None
    if policy_meta and req.policy_config:
        policy_meta = {**policy_meta, **{k: v for k, v in req.policy_config.items() if v is not None}}

    custom_ctrl = req.custom_controller
    if custom_ctrl is None and req.custom_controller_id:
        custom_ctrl = load_deployed_controller(CONTROLLERS_DIR, req.custom_controller_id)
        if custom_ctrl is None:
            raise HTTPException(
                status_code=404,
                detail=f"Không tìm thấy bộ điều khiển MathLab: {req.custom_controller_id}",
            )

    materials_map = _load_materials()
    imp_mat = dict(materials_map.get(req.impact_material_id) or materials_map.get("PETG_Tough") or {})
    if imp_mat and "name" not in imp_mat:
        imp_mat["name"] = req.impact_material_id

    # Route official MicroDuck directly to native 15-DOF MuJoCo MJCF physics
    has_official_microduck = req.template_id == "microduck_official" or (
        bool(req.scene_items)
        and any(
            it.get("mjcfSourceTemplateId") == "microduck_official"
            or str(it.get("ref_id") or "").startswith("mjcf_microduck_")
            for it in (req.scene_items or [])
        )
    )
    if has_official_microduck:
        try:
            return run_native_mjcf_simulation(
                base_dir=BASE_DIR,
                template_id="microduck_official",
                pose="STAND",
                duration_s=req.duration_s,
                gravity_z=req.gravity_z,
                surface_friction=req.surface_friction,
                drop_height_m=req.drop_height_m,
                onnx_model_path=req.onnx_model_path,
                policy_meta=policy_meta,
                weight_config=req.weight_config,
                actuator_config=req.actuator_config,
                sensor_config=req.sensor_config,
                control_config=req.control_config,
                custom_controller=custom_ctrl,
                hazards=req.hazards,
                impact_material=imp_mat,
                shell_wall_mm=req.shell_wall_mm,
            )
        except (RuntimeError, FileNotFoundError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    has_official_orion = req.template_id == "orion_quadruped" or (
        bool(req.scene_items)
        and any(it.get("mjcfSourceTemplateId") == "orion_quadruped" for it in (req.scene_items or []))
    )
    if has_official_orion:
        try:
            return run_native_orion_simulation(
                base_dir=BASE_DIR,
                template_id="orion_quadruped",
                duration_s=req.duration_s,
                gravity_z=req.gravity_z,
                surface_friction=req.surface_friction,
                drop_height_m=req.drop_height_m,
                onnx_model_path=req.onnx_model_path,
                policy_meta=policy_meta,
                weight_config=req.weight_config,
                actuator_config=req.actuator_config,
                sensor_config=req.sensor_config,
                control_config=req.control_config,
                custom_controller=custom_ctrl,
                hazards=req.hazards,
                impact_material=imp_mat,
                shell_wall_mm=req.shell_wall_mm,
            )
        except (RuntimeError, FileNotFoundError, ValueError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    assembly = req.assembly
    if req.scene_items and len(req.scene_items) > 0:
        assembly = scene_items_to_sim_assembly(req.scene_items, registry)
    elif assembly is None:
        templates = load_robot_templates(TEMPLATES_DIR)
        tid = req.template_id or "4_wheel_rover"
        if tid not in templates:
            raise HTTPException(status_code=404, detail=f"Template not found: {tid}")
        assembly = templates[tid]

    try:
        return run_mujoco_simulation(
            assembly=assembly,
            hardware_registry=registry,
            controller_name=req.controller,
            duration_s=req.duration_s,
            gravity_z=req.gravity_z,
            surface_friction=req.surface_friction,
            air_density=req.air_density,
            drop_height_m=req.drop_height_m,
            onnx_model_path=req.onnx_model_path,
            weight_config=req.weight_config,
            actuator_config=req.actuator_config,
            sensor_config=req.sensor_config,
            control_config=req.control_config,
            custom_controller=custom_ctrl,
            policy_meta=policy_meta,
            hazards=req.hazards,
            impact_material=imp_mat,
            shell_wall_mm=req.shell_wall_mm,
            wind_mps=req.wind_mps,
            drag_coeff=req.drag_coeff,
        )
    except (RuntimeError, FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/cad/import-dxf")
def post_import_dxf(req: ImportDxfRequest) -> dict[str, Any]:
    try:
        return import_dxf_to_sketch_entities(req.content_base64)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Lỗi đọc file DXF: {exc}") from exc


@app.post("/api/slicer/estimate-part")
def post_slicer_estimate_part(req: SlicerPartRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    return estimate_or_slice_part(
        volume_cm3=max(0.01, req.volume_cm3),
        surface_area_cm2=max(0.1, req.surface_area_cm2),
        dimensions_mm=req.dimensions_mm if len(req.dimensions_mm) == 3 else [60.0, 40.0, 10.0],
        material=mat,
        infill=req.infill,
        wall_loops=req.wall_loops,
        layer_height_mm=req.layer_height_mm,
        nozzle_mm=req.nozzle_mm,
    )


@app.post("/api/sim/export-mjcf")
def export_mjcf_file(req: ExportMjcfRequest) -> dict[str, Any]:
    import base64

    if not req.mjcf_xml.strip():
        raise HTTPException(status_code=400, detail="Nội dung MJCF XML rỗng.")
    safe_name = "".join(ch for ch in req.filename if ch.isalnum() or ch in ("_", "-")) or "robocad_sim"
    EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = EXPORTS_DIR / f"{safe_name}.xml"
    raw = req.mjcf_xml.encode("utf-8")
    out_path.write_bytes(raw)
    return {
        "status": "exported",
        "filename": out_path.name,
        "path": str(out_path),
        "size_bytes": len(raw),
        "content_base64": base64.b64encode(raw).decode("ascii"),
    }


@app.post("/api/sim/domain-sweep")
def post_sim_domain_sweep(req: DomainSweepRequest) -> dict[str, Any]:
    registry = load_hardware_registry(PARTS_DIR)
    policy_meta = load_policy_meta(POLICIES_DIR, req.policy_id, builtin_dir=BUILTIN_POLICIES_DIR) if req.policy_id else None
    if policy_meta and req.policy_config:
        policy_meta = {**policy_meta, **{k: v for k, v in req.policy_config.items() if v is not None}}
    custom_ctrl = load_deployed_controller(CONTROLLERS_DIR, req.custom_controller_id) if req.custom_controller_id else None
    try:
        return run_domain_randomization_sweep(
            base_dir=BASE_DIR,
            templates_dir=TEMPLATES_DIR,
            hardware_registry=registry,
            template_id=req.template_id,
            scene_items=req.scene_items,
            controller_name=req.controller,
            policy_meta=policy_meta,
            custom_controller=custom_ctrl,
            duration_s=req.duration_s,
        )
    except (RuntimeError, FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/sim/export-gazebo")
def export_gazebo_file(req: ExportGazeboRequest) -> dict[str, Any]:
    fmt = req.format.lower().strip()
    if fmt not in ("urdf", "sdf"):
        raise HTTPException(status_code=400, detail="Định dạng hỗ trợ: 'urdf' (RViz2) hoặc 'sdf' (Gazebo).")
    safe_name = "".join(ch for ch in req.filename if ch.isalnum() or ch in ("_", "-")) or "robocad_robot"
    EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = EXPORTS_DIR / f"{safe_name}.{fmt}"

    if not (req.scene_items and len(req.scene_items) > 0) and req.template_id == "orion_quadruped" and fmt == "urdf":
        import xml.etree.ElementTree as ET

        urdf_src = BASE_DIR / "library" / "templates" / "orion_quadruped" / "orion_urdf_rl.urdf"
        if not urdf_src.is_file():
            raise HTTPException(status_code=404, detail="Không tìm thấy file URDF Orion Quadruped.")
        root = ET.fromstring(urdf_src.read_text(encoding="utf-8"))
        seen_joints: set[str] = set()
        for j in list(root.findall("joint")):
            jn = j.attrib.get("name", "")
            if jn in seen_joints:
                root.remove(j)
            else:
                seen_joints.add(jn)
        import base64

        xml_text = ET.tostring(root, encoding="unicode")
        raw = xml_text.encode("utf-8")
        out_path.write_bytes(raw)
        return {
            "status": "exported",
            "format": fmt,
            "filename": out_path.name,
            "path": str(out_path),
            "size_bytes": len(raw),
            "xml_preview": xml_text[:4000],
            "content_base64": base64.b64encode(raw).decode("ascii"),
        }

    registry = load_hardware_registry(PARTS_DIR)
    if req.scene_items and len(req.scene_items) > 0:
        assembly = scene_items_to_sim_assembly(req.scene_items, registry)
    else:
        templates = load_robot_templates(TEMPLATES_DIR)
        raw_tid = req.template_id or "4_wheel_rover"
        if raw_tid == "orion_quadruped" and fmt == "sdf":
            tid = "quadruped_4leg"
        elif raw_tid == "microduck_official":
            tid = "biped_microduck"
        else:
            tid = raw_tid
        if tid not in templates:
            raise HTTPException(status_code=404, detail=f"Không tìm thấy template: {tid}")
        assembly = templates[tid]
    import base64

    xml_text = export_urdf_xml(assembly, registry) if fmt == "urdf" else export_gazebo_sdf_xml(assembly, registry)
    raw = xml_text.encode("utf-8")
    out_path.write_bytes(raw)
    return {
        "status": "exported",
        "format": fmt,
        "filename": out_path.name,
        "path": str(out_path),
        "size_bytes": len(raw),
        "xml_preview": xml_text[:4000],
        "content_base64": base64.b64encode(raw).decode("ascii"),
    }


@app.post("/api/mathlab/autotune")
def post_mathlab_autotune(req: MathLabSimulateRequest) -> dict[str, Any]:
    try:
        return auto_tune_pid(
            name=req.name,
            params=req.params,
            states=req.states,
            control_expr=req.control_expr,
            aux_exprs=req.aux_exprs,
            dt_s=req.dt_s,
            duration_s=req.duration_s,
            target_controller_kind=req.target_controller_kind,
            primary_state=req.primary_state or "w",
            ref_key=req.ref_key,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Lỗi Auto-Tune PID: {exc}") from exc


@app.post("/api/mathlab/bode")
def post_mathlab_bode(req: MathLabBodeRequest) -> dict[str, Any]:
    try:
        return compute_bode_response(
            target_controller_kind=req.target_controller_kind,
            params=req.params,
            states=req.states,
            control_expr=req.control_expr,
            aux_exprs=req.aux_exprs,
            primary_state=req.primary_state,
            ref_key=req.ref_key,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Lỗi tính Bode: {exc}") from exc


@app.post("/api/slam/plan-path")
def post_slam_plan_path(req: SlamPlanPathRequest) -> dict[str, Any]:
    try:
        return plan_astar_path(
            width_m=req.width_m,
            height_m=req.height_m,
            obstacles=req.obstacles,
            start_xy=req.start_xy,
            goal_xy=req.goal_xy,
            resolution_m=req.resolution_m,
            inflation_m=req.inflation_m,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Lỗi tìm đường A*: {exc}") from exc


# ---------- Tab 6: Auto Sizing Advisor (Motors / Batteries / Boards / Materials) ----------


@app.post("/api/advisor/recommend")
def post_advisor_recommend(req: AdvisorRecommendRequest) -> dict[str, Any]:
    try:
        registry = load_hardware_registry(PARTS_DIR)
        materials = _load_materials()
        return recommend_components_and_materials(
            hardware_registry=registry,
            materials=materials,
            sim_data=req.sim_data,
            math_data=req.math_data,
            part_physics=req.part_physics,
            requirements=req.requirements,
            fem_data=req.fem_data,
        )
    except Exception as exc:
        print(f"[ERROR] Advisor recommendation failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi phân tích gợi ý Tab 6: {exc}") from exc


# ---------- Tab 5: MathLab Formula Simulation, LQR Design & Code Generation ----------


@app.get("/api/mathlab/presets")
def get_mathlab_presets() -> dict[str, Any]:
    return {"presets": list(MATH_PRESETS.values())}


@app.post("/api/mathlab/simulate")
def post_mathlab_simulate(req: MathLabSimulateRequest) -> dict[str, Any]:
    try:
        return run_math_simulation(
            name=req.name,
            params=req.params,
            states=req.states,
            control_expr=req.control_expr,
            aux_exprs=req.aux_exprs,
            dt_s=req.dt_s,
            duration_s=req.duration_s,
            target_controller_kind=req.target_controller_kind,
            primary_state=req.primary_state,
            ref_key=req.ref_key,
            plot_y_keys=req.plot_y_keys,
            phase_pair=req.phase_pair,
            auto_lqr=req.auto_lqr,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[ERROR] MathLab simulation error: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi mô phỏng MathLab: {exc}") from exc


@app.get("/api/mathlab/controllers")
def get_mathlab_controllers() -> dict[str, Any]:
    return {"controllers": list_deployed_controllers(CONTROLLERS_DIR)}


@app.post("/api/mathlab/deploy-to-sim")
def post_mathlab_deploy(req: MathLabDeployRequest) -> dict[str, Any]:
    try:
        ctrl = save_deployed_controller(CONTROLLERS_DIR, req.model_dump())
        return {"status": "deployed", "controller": ctrl}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


class MathLabVerifyCodeRequest(BaseModel):
    lang: str = "matlab_m"
    code: str
    name: str = "Custom Model"
    target_controller_kind: str = "custom"
    params: dict[str, float] = Field(default_factory=dict)
    states: list[dict[str, Any]] = Field(default_factory=list)
    control_expr: str = "0"
    aux_exprs: dict[str, str] = Field(default_factory=dict)
    dt_s: float = 0.002
    duration_s: float = 2.0
    primary_state: str | None = None
    ref_key: str | None = None


@app.post("/api/mathlab/verify-code")
def post_mathlab_verify_code(req: MathLabVerifyCodeRequest) -> dict[str, Any]:
    try:
        return verify_generated_code(
            lang=req.lang,
            code=req.code,
            name=req.name,
            params=req.params,
            states=req.states,
            control_expr=req.control_expr,
            aux_exprs=req.aux_exprs,
            dt_s=req.dt_s,
            duration_s=req.duration_s,
            target_controller_kind=req.target_controller_kind,
            primary_state=req.primary_state,
            ref_key=req.ref_key,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[ERROR] MathLab SIL verify error: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi kiểm chứng code MathLab: {exc}") from exc


class RoboticsFkRequest(BaseModel):
    dh_links: list[dict[str, Any]]
    q_rad: list[float]


class RoboticsIkRequest(BaseModel):
    dh_links: list[dict[str, Any]]
    target_pos_m: list[float]
    target_rpy_deg: list[float] | None = None
    q_init: list[float] | None = None
    solve_orientation: bool = False


class RoboticsPlanRequest(BaseModel):
    name: str = "Robot 3D"
    dh_links: list[dict[str, Any]]
    waypoints: list[dict[str, Any]]
    space: str = "joint"
    solve_orientation: bool = False
    payload_kg: float = 0.0
    dt_s: float = 0.025
    obstacles_3d: list[dict[str, Any]] | None = None


class RoboticsFromAssemblyRequest(BaseModel):
    items: list[dict[str, Any]]


class OverhangAnalysisRequest(BaseModel):
    vertices: list[float]
    indices: list[int]
    threshold_deg: float = 45.0


class AssemblyExportStepRequest(BaseModel):
    filename: str = "robocad_assembly"
    items: list[dict[str, Any]]


class ProjectBundleRequest(BaseModel):
    project_name: str = "robocad_project"
    state_json: dict[str, Any] = Field(default_factory=dict)


class RoboticsVerifyFirmwareRequest(BaseModel):
    stm32_header_code: str
    ref_frames: list[dict[str, Any]]


@app.get("/api/mathlab/robotics/presets")
def get_mathlab_robotics_presets() -> dict[str, Any]:
    return {"presets": list(ROBOTICS_3D_PRESETS.values())}


@app.post("/api/mathlab/robotics/fk")
def post_mathlab_robotics_fk(req: RoboticsFkRequest) -> dict[str, Any]:
    import math as _math

    if len(req.dh_links) == 0:
        raise HTTPException(status_code=400, detail="Danh sách khớp DH trống.")
    if len(req.q_rad) != len(req.dh_links):
        raise HTTPException(status_code=400, detail="Số góc khớp q_rad phải bằng số khớp DH.")
    try:
        fk = compute_fk_chain(req.dh_links, req.q_rad)
        jac = compute_jacobian(req.dh_links, req.q_rad, fk)
        q_deg = [
            round(float(v), 4)
            if str(req.dh_links[i].get("joint_type", "revolute")) == "prismatic"
            else round(_math.degrees(float(v)), 2)
            for i, v in enumerate(req.q_rad)
        ]
        return {
            "q_rad": [round(float(v), 6) for v in req.q_rad],
            "q_deg": q_deg,
            "joint_positions": [[round(float(c), 5) for c in pt] for pt in fk["joint_positions"]],
            "joint_axes": [[round(float(c), 5) for c in ax] for ax in fk["joint_axes"]],
            "ee_pos": [round(float(v), 5) for v in fk["ee_pos"]],
            "ee_rpy_deg": fk["ee_rpy_deg"],
            "ee_axes": fk["ee_axes"],
            "ee_matrix": fk["ee_matrix"],
            "manipulability": jac["manipulability"],
            "sigma_min": jac["sigma_min"],
            "singularity_warning": jac["singularity_warning"],
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi tính FK 3D: {exc}") from exc


@app.post("/api/mathlab/robotics/ik")
def post_mathlab_robotics_ik(req: RoboticsIkRequest) -> dict[str, Any]:
    try:
        return solve_ik_dls(
            dh_links=req.dh_links,
            target_pos_m=req.target_pos_m,
            target_rpy_deg=req.target_rpy_deg,
            q_init=req.q_init,
            solve_orientation=req.solve_orientation,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[ERROR] Robotics IK error: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi giải IK 3D: {exc}") from exc


@app.post("/api/mathlab/robotics/plan")
def post_mathlab_robotics_plan(req: RoboticsPlanRequest) -> dict[str, Any]:
    try:
        return plan_robotics_trajectory(
            name=req.name,
            dh_links=req.dh_links,
            waypoints=req.waypoints,
            space=req.space,
            solve_orientation=req.solve_orientation,
            payload_kg=req.payload_kg,
            dt_s=req.dt_s,
            obstacles_3d=req.obstacles_3d,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[ERROR] Robotics plan error: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi quy hoạch quỹ đạo 3D: {exc}") from exc


@app.post("/api/mathlab/robotics/from-assembly")
def post_mathlab_robotics_from_assembly(req: RoboticsFromAssemblyRequest) -> dict[str, Any]:
    try:
        return extract_dh_from_assembly(req.items)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi trích xuất DH từ Tab 3: {exc}") from exc


@app.post("/api/cad/overhang-analysis")
def post_cad_overhang_analysis(req: OverhangAnalysisRequest) -> dict[str, Any]:
    return analyze_fdm_overhangs(req.vertices, req.indices, req.threshold_deg)


@app.post("/api/assembly/export-step")
def post_assembly_export_step(req: AssemblyExportStepRequest) -> dict[str, Any]:
    try:
        return export_assembly_step_file(req.items, EXPORTS_DIR, req.filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi xuất STEP đa thân: {exc}") from exc


@app.post("/api/project/export-bundle")
def post_project_export_bundle(req: ProjectBundleRequest) -> dict[str, Any]:
    import base64
    import re
    import zipfile

    safe = re.sub(r"[^a-zA-Z0-9_-]+", "_", (req.project_name or "robocad_project").strip()).strip("_") or "robocad_project"
    EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = EXPORTS_DIR / f"{safe}.robocad.zip"
    manifest = (
        f"RoboCAD Studio v5.0 Unified Project Bundle\n"
        f"Project: {req.project_name}\n"
        f"Format: robocad-bundle-v1 (7 tabs unified)\n"
    )
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("project_state.json", json.dumps(req.state_json, indent=2, ensure_ascii=False))
        zf.writestr("README_MANIFEST.txt", manifest)
    raw = zip_path.read_bytes()
    return {
        "status": "exported",
        "filename": zip_path.name,
        "path": str(zip_path),
        "size_bytes": len(raw),
        "content_base64": base64.b64encode(raw).decode("ascii"),
    }


@app.post("/api/mathlab/robotics/verify-firmware")
def post_mathlab_robotics_verify_firmware(req: RoboticsVerifyFirmwareRequest) -> dict[str, Any]:
    try:
        return verify_robotics_firmware_cpp(
            stm32_header_code=req.stm32_header_code,
            ref_frames=req.ref_frames,
        )
    except Exception as exc:
        print(f"[ERROR] Robotics firmware SIL error: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi kiểm chứng firmware C++: {exc}") from exc


@app.post("/api/mathlab/export-code")
def post_mathlab_export_code(req: MathLabExportCodeRequest) -> dict[str, Any]:
    ext = req.ext.lower().lstrip(".")
    if ext not in ("m", "h", "py", "ino", "c"):
        raise HTTPException(status_code=400, detail="Định dạng xuất hỗ trợ: .m, .h, .py, .ino, .c")
    if not req.code.strip():
        raise HTTPException(status_code=400, detail="Nội dung mã nguồn rỗng.")
    safe_name = "".join(ch for ch in req.filename if ch.isalnum() or ch in ("_", "-")) or "robocad_mathlab"
    EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = EXPORTS_DIR / f"{safe_name}.{ext}"
    out_path.write_text(req.code, encoding="utf-8")
    return {
        "status": "exported",
        "path": str(out_path),
        "size_bytes": out_path.stat().st_size,
    }


# ---------- Tab 7: Map, Sensor & SLAM Sandbox ----------


@app.get("/api/slam/presets")
def get_slam_presets() -> dict[str, Any]:
    return {"presets": list(MAP_PRESETS.values())}


class SlamPolicyUploadRequest(BaseModel):
    filename: str
    content_base64: str | None = None
    code_text: str | None = None
    name: str | None = None
    description: str | None = None


class SlamEvalPolicyRequest(BaseModel):
    policy_id: str
    width_m: float = 12.0
    height_m: float = 10.0
    obstacles: list[dict[str, Any]] = Field(default_factory=list)
    start_pose: list[float] = Field(default_factory=lambda: [1.4, 1.5, 0.0])
    goal: list[float] = Field(default_factory=lambda: [10.2, 8.2])
    max_speed_mps: float = 0.9
    max_range_m: float = 6.5
    max_time_s: float = 30.0


class SlamBenchmarkRequest(BaseModel):
    policy_ids: list[str] | None = None
    width_m: float = 12.0
    height_m: float = 10.0
    obstacles: list[dict[str, Any]] = Field(default_factory=list)
    start_pose: list[float] = Field(default_factory=lambda: [1.4, 1.5, 0.0])
    goal: list[float] = Field(default_factory=lambda: [10.2, 8.2])
    max_speed_mps: float = 0.9
    max_range_m: float = 6.5
    max_time_s: float = 28.0


@app.get("/api/slam/policies")
def get_slam_policies() -> dict[str, Any]:
    return {"policies": list_slam_policies(SLAM_POLICIES_DIR, builtin_dir=BUILTIN_SLAM_POLICIES_DIR)}


@app.post("/api/slam/policies/upload")
def post_upload_slam_policy(req: SlamPolicyUploadRequest) -> dict[str, Any]:
    try:
        meta = save_slam_policy(
            SLAM_POLICIES_DIR,
            filename=req.filename,
            content_base64=req.content_base64,
            code_text=req.code_text,
            name=req.name,
            description=req.description,
        )
        return {"status": "uploaded", "policy": meta}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi nạp policy/thuật toán SLAM: {exc}") from exc


@app.delete("/api/slam/policies/{policy_id}")
def delete_slam_policy_api(policy_id: str) -> dict[str, Any]:
    ok = delete_slam_policy(SLAM_POLICIES_DIR, policy_id)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Không thể xóa policy (không tồn tại hoặc mặc định): {policy_id}")
    return {"deleted": policy_id}


@app.get("/api/slam/policies/{policy_id}/download")
def download_slam_policy_file(policy_id: str) -> Response:
    meta = load_slam_policy(SLAM_POLICIES_DIR, policy_id, builtin_dir=BUILTIN_SLAM_POLICIES_DIR)
    if meta is None:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy SLAM policy: {policy_id}")
    fpath = Path(str(meta.get("path") or ""))
    if not fpath.is_file():
        raise HTTPException(status_code=404, detail="File policy không tồn tại trên ổ đĩa.")
    raw = fpath.read_bytes()
    return Response(
        content=raw,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{meta.get("filename") or fpath.name}"'},
    )


@app.post("/api/slam/evaluate-policy")
def post_slam_evaluate_policy(req: SlamEvalPolicyRequest) -> dict[str, Any]:
    meta = load_slam_policy(SLAM_POLICIES_DIR, req.policy_id, builtin_dir=BUILTIN_SLAM_POLICIES_DIR)
    if meta is None:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy SLAM policy: {req.policy_id}")
    try:
        return evaluate_nav_policy(
            meta,
            width_m=req.width_m,
            height_m=req.height_m,
            obstacles=req.obstacles,
            start_pose=req.start_pose,
            goal=req.goal,
            max_speed_mps=req.max_speed_mps,
            max_range_m=req.max_range_m,
            max_time_s=req.max_time_s,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Lỗi chạy kiểm nghiệm SLAM policy: {exc}") from exc


@app.post("/api/slam/benchmark")
def post_slam_benchmark(req: SlamBenchmarkRequest) -> dict[str, Any]:
    return benchmark_slam_policies(
        SLAM_POLICIES_DIR,
        BUILTIN_SLAM_POLICIES_DIR,
        policy_ids=req.policy_ids,
        width_m=req.width_m,
        height_m=req.height_m,
        obstacles=req.obstacles,
        start_pose=req.start_pose,
        goal=req.goal,
        max_speed_mps=req.max_speed_mps,
        max_range_m=req.max_range_m,
        max_time_s=req.max_time_s,
    )


@app.post("/api/slam/run")
def post_slam_run(req: SlamRunRequest) -> dict[str, Any]:
    try:
        return run_slam_simulation(
            preset_id=req.preset_id,
            width_m=req.width_m,
            height_m=req.height_m,
            resolution_m=req.resolution_m,
            obstacles=req.obstacles,
            waypoints=req.waypoints,
            scene_items=req.scene_items,
            lidar_mount_mm=req.lidar_mount_mm,
            num_rays=req.num_rays,
            fov_deg=req.fov_deg,
            max_range_m=req.max_range_m,
            range_noise_std=req.range_noise_std,
            odom_noise_std=req.odom_noise_std,
            slip_bias=req.slip_bias,
            gyro_bias_rps=req.gyro_bias_rps,
            robot_speed_mps=req.robot_speed_mps,
            seed=req.seed,
            dynamic_obstacles=req.dynamic_obstacles,
            enable_dwa=req.enable_dwa,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[ERROR] SLAM simulation failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi mô phỏng SLAM Tab 7: {exc}") from exc


@app.post("/api/slam/depth-frame")
def post_slam_depth_frame(req: SlamDepthFrameRequest) -> dict[str, Any]:
    return render_rgbd_depth_frame(
        robot_pose=req.robot_pose,
        static_obstacles=req.static_obstacles,
        dynamic_obstacles=req.dynamic_obstacles,
        fov_h_deg=req.fov_h_deg,
        fov_v_deg=req.fov_v_deg,
        cols=req.cols,
        rows=req.rows,
        max_range_m=req.max_range_m,
    )


# ---------- v6.0 Production Upgrades: GD&T ISO 286, CNC CAM, HIL, Kalman/EKF & Tab 8 PCB EDA ----------


@app.get("/api/cad/iso286-fit")
def get_iso286_fit(
    nominal_mm: float = 8.0,
    fit_code: str = "H7/g6",
    iso2768_grade: str = "m",
) -> dict[str, Any]:
    return {
        **compute_iso286_fit(nominal_mm=nominal_mm, fit_code=fit_code, iso2768_grade=iso2768_grade),
        "available_fits": {k: v["label"] for k, v in ISO_286_FITS.items()},
    }


@app.post("/api/cad/cnc-gcode")
def post_cnc_gcode(req: CncGcodeRequest) -> dict[str, Any]:
    return {
        **generate_cnc_gcode(
            length_mm=req.length_mm,
            width_mm=req.width_mm,
            thickness_mm=req.thickness_mm,
            holes=req.holes,
            tool_dia_mm=req.tool_dia_mm,
            flutes=req.flutes,
            material=req.material,
            spindle_rpm=req.spindle_rpm,
            feed_mm_min=req.feed_mm_min,
            stepdown_mm=req.stepdown_mm,
            include_tabs=req.include_tabs,
            part_name=req.part_name,
        ),
        "materials": {k: v["label"] for k, v in CNC_MATERIALS.items()},
    }


@app.post("/api/sim/hil-compare")
def post_hil_compare(req: HilCompareRequest) -> dict[str, Any]:
    try:
        return compare_hil_experimental_log(req.sim_result, req.csv_text)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/sim/wind-tunnel")
def post_wind_tunnel(req: WindTunnelRequest) -> dict[str, Any]:
    return compute_wind_tunnel_analysis(
        dims_mm=req.dims_mm,
        mass_kg=req.mass_kg,
        wind_mps=req.wind_mps,
        robot_speed_mps=req.robot_speed_mps,
        air_density=req.air_density,
        drag_coeff=req.drag_coeff,
        lift_coeff=req.lift_coeff,
        include_streamlines=True,
        body_profile=req.body_profile,
        run_lbm_cfd=req.run_lbm_cfd,
        cfd_resolution=req.cfd_resolution,
    )


@app.get("/api/system/accel")
def get_system_accel() -> dict[str, Any]:
    return get_rust_accel_status()


@app.post("/api/system/benchmark-rust")
def post_benchmark_rust() -> dict[str, Any]:
    import time as _time
    import numpy as _np

    status = get_rust_accel_status()
    # 1. LBM D2Q9 benchmark (96x40 x 140 steps)
    r_py = solve_lbm_cfd_field(nx=96, ny=40, steps=140, force_python=True)
    r_rs = solve_lbm_cfd_field(nx=96, ny=40, steps=140, force_python=False)
    py_lbm_ms = float(r_py.get("solve_time_ms", 0.0))
    rs_lbm_ms = float(r_rs.get("solve_time_ms", 0.0))
    lbm_speedup = round(py_lbm_ms / max(0.05, rs_lbm_ms), 2) if status["available"] else 1.0

    # 2. PCB A* benchmark (120x90 grid with barrier wall)
    occ_f = _np.zeros((90, 120), dtype=_np.uint8)
    occ_b = _np.zeros((90, 120), dtype=_np.uint8)
    occ_f[20:70, 58] = 1
    t0 = _time.perf_counter()
    p_rs = rust_pcb_astar(120, 90, 10, 45, 108, 45, occ_f, occ_b)
    astar_rust_ms = (_time.perf_counter() - t0) * 1000.0

    # 3. LiDAR 180-ray benchmark (20 scans)
    ang = _np.linspace(-_np.pi, _np.pi, 180, endpoint=False)
    segs = _np.array([[0, 0, 12, 0], [12, 0, 12, 10], [12, 10, 0, 10], [0, 10, 0, 0], [4, 3, 6, 3], [6, 3, 6, 7], [6, 7, 4, 7], [4, 7, 4, 3]], dtype=_np.float64)
    t0 = _time.perf_counter()
    for _ in range(20):
        rust_lidar_raycast((2.0, 2.0, 0.3), ang, segs, 8.0)
    lidar_rust_ms = (_time.perf_counter() - t0) * 1000.0

    return {
        "rust_available": status["available"],
        "cpu_threads": status["cpu_threads"],
        "lbm_96x40_x140_py_ms": round(py_lbm_ms, 2),
        "lbm_96x40_x140_rust_ms": round(rs_lbm_ms, 2),
        "lbm_speedup_x": lbm_speedup,
        "astar_120x90_rust_ms": round(astar_rust_ms, 3),
        "astar_path_len": len(p_rs or []),
        "lidar_20x180ray_rust_ms": round(lidar_rust_ms, 3),
    }


@app.get("/api/mathlab/kalman/presets")
def get_kalman_presets() -> dict[str, Any]:
    return {"presets": list(KALMAN_PRESETS.values())}


@app.post("/api/mathlab/kalman/simulate")
def post_kalman_simulate(req: KalmanSimRequest) -> dict[str, Any]:
    return run_kalman_filter_sim(
        preset_id=req.preset_id,
        params=req.params,
        duration_s=req.duration_s,
        dt_s=req.dt_s,
        seed=req.seed,
    )


@app.get("/api/pcb/presets")
def get_pcb_presets() -> dict[str, Any]:
    return {"presets": list(PCB_PRESETS.values())}


@app.get("/api/pcb/catalog")
def get_pcb_catalog() -> dict[str, Any]:
    return {"catalog": list_footprint_catalog()}


@app.post("/api/pcb/from-assembly")
def post_pcb_from_assembly(req: PcbFromAssemblyRequest) -> dict[str, Any]:
    return build_pcb_from_assembly(
        assembly_items=req.assembly_items,
        preset_id=req.preset_id,
        board_w_mm=req.board_w_mm,
        board_h_mm=req.board_h_mm,
        copper_oz=req.copper_oz,
        temp_rise_c=req.temp_rise_c,
    )


@app.post("/api/pcb/route-and-check")
def post_pcb_route_and_check(req: PcbDocRequest) -> dict[str, Any]:
    return route_pcb_2layer(req.doc)


class PcbImpedanceRequest(BaseModel):
    target_z_ohm: float = 90.0
    mode: str = "diff_microstrip"
    layer_count: int = 4
    copper_oz: float = 1.0
    er: float = 4.5
    dielectric_mm: float | None = None


@app.post("/api/pcb/impedance")
def post_pcb_impedance(req: PcbImpedanceRequest) -> dict[str, Any]:
    return compute_impedance_ipc2141(
        target_z_ohm=req.target_z_ohm,
        mode=req.mode,
        layer_count=req.layer_count,
        copper_oz=req.copper_oz,
        er=req.er,
        dielectric_mm=req.dielectric_mm,
    )


@app.post("/api/pcb/ipc2221")
def post_pcb_ipc2221(req: PcbIpc2221Request) -> dict[str, Any]:
    return compute_ipc2221_trace(
        current_a=req.current_a,
        copper_oz=req.copper_oz,
        temp_rise_c=req.temp_rise_c,
        length_mm=req.length_mm,
        layer=req.layer,
    )


@app.post("/api/pcb/export-pack")
def post_pcb_export_pack(req: PcbDocRequest) -> dict[str, Any]:
    try:
        return export_pcb_manufacturing_pack(req.doc, EXPORTS_DIR, filename=req.filename)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi xuất gói sản xuất PCB/Gerber: {exc}") from exc


@app.post("/api/slam/export-map")
def post_slam_export_map(req: SlamExportRequest) -> dict[str, Any]:
    try:
        return export_slam_map(MAPS_DIR, req.filename, req.slam_result)
    except Exception as exc:
        print(f"[ERROR] SLAM map export failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi xuất bản đồ SLAM: {exc}") from exc


@app.post("/api/calibration/material")
def calibrate_material(req: CalibrationRequest) -> dict[str, Any]:
    try:
        res = calibrate_material_profile(
            materials_path=MATERIALS_FILE,
            material_id=req.material_id,
            simulated_mass_g=req.simulated_mass_g,
            measured_mass_g=req.measured_mass_g,
            measured_slip_angle_deg=req.measured_slip_angle_deg,
            measured_friction_mu=req.measured_friction_mu,
        )
        cache.clear()
        return res
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


# ---------- Tab 4: FEA, Print Orientation Advisor, Fatigue & Thermal ----------


@app.post("/api/fea/analyze-part")
def run_custom_part_fea(req: CustomCadFeaRequest) -> dict[str, Any]:
    """Run REAL 3D Gmsh tetrahedral meshing + SciPy sparse FEM on custom Tab 2 B-Rep part."""
    import numpy as np

    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    solid, _iso_holes, _primary_t, _feature_log = evaluate_feature_tree(
        sketches=req.sketches,
        features=req.features,
        material=mat,
    )
    if solid is None:
        raise HTTPException(status_code=400, detail="Chi tiết 3D rỗng — hãy dựng khối ở Tab 2 trước khi chạy FEM.")
    oriented = apply_print_orientation(solid, req.print_orientation)
    mesh_data = export_mesh_and_physics(
        oriented,
        density_g_cm3=float(mat["density_g_cm3"]),
        infill=req.infill,
        is_solid_metal=mat.get("category") in ("metal_cnc", "sheet_cut"),
        calibration_mass_factor=float(mat.get("calibration_mass_factor", 1.0)),
    )
    phys = mesh_data["physics"]
    surf_verts = np.asarray(mesh_data["vertices"], dtype=np.float64).reshape(-1, 3)
    face_meta = mesh_data.get("face_metadata") or []
    fixed_face_meta = next((f for f in face_meta if f.get("face_id") == req.fixed_face_id), None) if req.fixed_face_id is not None else None
    load_face_meta = next((f for f in face_meta if f.get("face_id") == req.target_face_id), None) if req.target_face_id is not None else None

    with tempfile.TemporaryDirectory() as tmpd:
        step_out = Path(tmpd) / "part_fem.step"
        export_part_file(oriented, step_out, "step")
        try:
            return run_real_3d_fem_gmsh(
                step_path=step_out,
                surface_verts_mm=surf_verts,
                material_name=req.material_id,
                material=mat,
                target_face_id=req.target_face_id,
                joint_force_n=req.joint_force_n,
                shock_force_n=req.shock_force_n,
                surface_pressure_mpa=req.surface_pressure_mpa,
                include_gravity=req.include_gravity,
                print_orientation=req.print_orientation,
                heat_load_w=req.heat_load_w,
                ambient_temp_c=req.ambient_temp_c,
                load_cycles_target=req.load_cycles_target,
                area_cm2=float(phys.get("surface_area_cm2", 120.0)),
                mass_kg=float(phys.get("mass_kg", 0.05)),
                fixed_face_id=req.fixed_face_id,
                fixed_face_center_mm=fixed_face_meta.get("center_mm") if fixed_face_meta else None,
                fixed_face_normal=fixed_face_meta.get("normal") if fixed_face_meta else None,
                load_face_center_mm=load_face_meta.get("center_mm") if load_face_meta else None,
                load_face_normal=load_face_meta.get("normal") if load_face_meta else None,
                geometry_pre_oriented=True,
            )
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Lỗi giải FEM 3D Gmsh: {exc}") from exc


@app.post("/api/fea/analyze")
def run_fea(req: FeaRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    cad_data = _generate_cached_part(
        wizard_type=req.wizard_type,
        params=req.params,
        material_id=req.material_id,
        infill=req.infill,
        apply_tolerance=False,
        orientation=req.print_orientation,
    )
    return run_fea_and_thermal_analysis(
        mesh_data=cad_data,
        material_name=req.material_id,
        material=mat,
        target_face_id=req.target_face_id,
        joint_force_n=req.joint_force_n,
        shock_force_n=req.shock_force_n,
        surface_pressure_mpa=req.surface_pressure_mpa,
        include_gravity=req.include_gravity,
        print_orientation=req.print_orientation,
        heat_load_w=req.heat_load_w,
        ambient_temp_c=req.ambient_temp_c,
        load_cycles_target=req.load_cycles_target,
    )


# ---------- Tab 5: Slicer CLI, A/B Snapshots & Technical Report ----------


@app.post("/api/slicer/estimate")
def run_slicer(req: SlicerRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    cad_data = _generate_cached_part(
        wizard_type=req.wizard_type,
        params=req.params,
        material_id=req.material_id,
        infill=req.infill,
        apply_tolerance=True,
        orientation=req.orientation,
    )
    phys = cad_data["physics"]
    return estimate_or_slice_part(
        volume_cm3=float(phys["volume_cm3"]),
        surface_area_cm2=float(phys["surface_area_cm2"]),
        dimensions_mm=phys["dimensions_mm"],
        material=mat,
        infill=req.infill,
        wall_loops=req.wall_loops,
        layer_height_mm=req.layer_height_mm,
        nozzle_mm=req.nozzle_mm,
    )


@app.get("/api/snapshots")
def get_snapshots() -> dict[str, Any]:
    return {"snapshots": list_snapshots(SNAPSHOTS_DIR)}


@app.post("/api/snapshots")
def create_snapshot(req: SnapshotCreateRequest) -> dict[str, Any]:
    return save_snapshot(SNAPSHOTS_DIR, req.model_dump())


@app.post("/api/snapshots/compare")
def post_compare_snapshots(req: SnapshotCompareRequest) -> dict[str, Any]:
    try:
        return compare_snapshots(SNAPSHOTS_DIR, req.id_a, req.id_b)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/report/html")
def post_generate_report(req: ReportRequest) -> dict[str, Any]:
    return generate_html_report(REPORTS_DIR, req.model_dump())


# ---------- AI Design Co-Pilot (Multi-Provider LLM + Closed-Loop OpenCascade) ----------


@app.get("/api/ai/config")
def get_ai_config_api() -> dict[str, Any]:
    cfg = load_ai_config(AI_CONFIG_FILE)
    return public_ai_config(cfg)


@app.post("/api/ai/config")
def update_ai_config_api(req: AiConfigUpdateRequest) -> dict[str, Any]:
    try:
        cfg = save_ai_config(AI_CONFIG_FILE, req.model_dump())
        return public_ai_config(cfg)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/ai/test-connection")
def test_ai_connection_api(req: AiTestConnectionRequest | None = None) -> dict[str, Any]:
    cfg = load_ai_config(AI_CONFIG_FILE)
    if req is not None:
        if req.provider:
            cfg["provider"] = req.provider.strip().lower()
        if req.model is not None and req.model.strip():
            cfg["model"] = req.model.strip()
        if req.base_url is not None:
            cfg["base_url"] = req.base_url.strip()
        if req.api_key is not None and req.api_key.strip():
            cfg["api_key"] = req.api_key.strip()
    return test_ai_connection(cfg)


@app.get("/api/ai/ollama/models")
def get_ollama_models_api(base_url: str = "http://127.0.0.1:11434") -> dict[str, Any]:
    return list_ollama_models(base_url)


@app.post("/api/ai/design")
def post_ai_design(req: AiDesignRequest) -> dict[str, Any]:
    try:
        cfg = load_ai_config(AI_CONFIG_FILE)
        materials = _load_materials()
        return generate_or_edit_design(
            prompt=req.prompt,
            cfg=cfg,
            materials=materials,
            parts_dir=PARTS_DIR,
            mode=req.mode,
            history=req.history,
            current_context=req.current_context,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[ERROR] AI design generation failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi sinh thiết kế AI: {exc}") from exc


@app.post("/api/ai/pipeline")
def post_ai_full_pipeline(req: AiPipelineRequest) -> dict[str, Any]:
    try:
        cfg = load_ai_config(AI_CONFIG_FILE)
        materials = _load_materials()
        return run_full_7tab_pipeline(
            prompt=req.prompt,
            cfg=cfg,
            materials=materials,
            parts_dir=PARTS_DIR,
            base_dir=BASE_DIR,
            templates_dir=TEMPLATES_DIR,
            controllers_dir=CONTROLLERS_DIR,
            policies_dir=POLICIES_DIR,
            policy_id=req.policy_id,
            history=req.history,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[ERROR] AI 7-tab pipeline failed: {exc}")
        raise HTTPException(status_code=500, detail=f"Lỗi chạy AI xuyên suốt 7 Tab: {exc}") from exc


# ---------- Live Interactive MuJoCo WebSocket (v5.0) ----------


@app.websocket("/ws/sim/live")
async def ws_sim_live(websocket: WebSocket) -> None:
    expected = os.environ.get("ROBOCAD_SESSION_TOKEN", "").strip()
    if expected:
        provided = (
            websocket.cookies.get("robocad_session", "").strip()
            or websocket.query_params.get("token", "").strip()
        )
        if provided != expected:
            await websocket.close(code=1008)
            return

    await websocket.accept()
    try:
        init_msg = await asyncio.wait_for(websocket.receive_json(), timeout=10.0)
        hw_reg = load_hardware_registry(PARTS_DIR)
        mats_ws = _load_materials()
        imp_mat_id = str(init_msg.get("impact_material_id") or "PETG_Tough")
        imp_mat_ws = dict(mats_ws.get(imp_mat_id) or mats_ws.get("PETG_Tough") or {})
        if imp_mat_ws and "name" not in imp_mat_ws:
            imp_mat_ws["name"] = imp_mat_id
        session = LiveMuJoCoSession(
            base_dir=BASE_DIR,
            templates_dir=TEMPLATES_DIR,
            template_id=str(init_msg.get("template_id") or "4_wheel_rover"),
            scene_items=init_msg.get("scene_items") if isinstance(init_msg.get("scene_items"), list) else None,
            hardware_registry=hw_reg,
            controller_name=init_msg.get("controller_name") or None,
            gravity_z=float(init_msg.get("gravity_z", -9.81)),
            surface_friction=float(init_msg.get("surface_friction", 0.85)),
            air_density=float(init_msg.get("air_density", 1.225)),
            weight_config=init_msg.get("weight_config") or None,
            actuator_config=init_msg.get("actuator_config") or None,
            control_config=init_msg.get("control_config") or None,
            hazards=init_msg.get("hazards") if isinstance(init_msg.get("hazards"), list) else None,
            material=imp_mat_ws,
            shell_wall_mm=float(init_msg.get("shell_wall_mm", 2.5)),
        )
        await websocket.send_json(
            {
                "type": "init",
                "robot_name": session.robot_name,
                "dt": session.dt,
                "body_catalog": session.body_catalog,
            }
        )

        stop_requested = False
        while not stop_requested:
            for _ in range(8):
                try:
                    msg = await asyncio.wait_for(websocket.receive_json(), timeout=0.004)
                except asyncio.TimeoutError:
                    break
                if not isinstance(msg, dict):
                    continue
                cmd = str(msg.get("cmd") or "").lower().strip()
                if cmd == "drive":
                    session.set_drive_cmd(
                        float(msg.get("vx", 0.0)),
                        float(msg.get("vy", 0.0)),
                        float(msg.get("wz", 0.0)),
                    )
                elif cmd == "push":
                    session.apply_push(
                        float(msg.get("fx", 0.0)),
                        float(msg.get("fy", 0.0)),
                        float(msg.get("fz", 0.0)),
                        float(msg.get("duration_s", 0.16)),
                    )
                elif cmd == "drop_now":
                    session.trigger_drop(
                        float(msg.get("mass_kg", 1.5)),
                        float(msg.get("height_mm", 650.0)),
                    )
                elif cmd == "pause":
                    session.paused = True
                elif cmd == "resume":
                    session.paused = False
                elif cmd == "reset":
                    session.reset()
                elif cmd == "stop":
                    stop_requested = True
                    break

            if stop_requested:
                break
            step_data = session.step_chunk(n_steps=20)
            await websocket.send_json({"type": "frame", **step_data})
            await asyncio.sleep(0.032)
    except WebSocketDisconnect:
        return
    except Exception as exc:
        try:
            await websocket.send_json({"type": "error", "detail": str(exc)})
            await websocket.close(code=1011)
        except Exception:
            pass


# ---------- Native Desktop App Static Bundle Hosting (Zero-CORS Same-Origin) ----------

FRONTEND_DIST_DIR = BASE_DIR / "apps" / "desktop" / "dist"
if (FRONTEND_DIST_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST_DIR / "assets")), name="desktop_assets")


@app.get("/", include_in_schema=False)
def serve_desktop_index() -> Response:
    index_file = FRONTEND_DIST_DIR / "index.html"
    if index_file.is_file():
        resp: Response = FileResponse(str(index_file), media_type="text/html")
    else:
        resp = Response(
            content="RoboCAD Studio API Sidecar is ready. Build frontend with: cd apps/desktop && npm run build",
            media_type="text/plain",
        )
    token = os.environ.get("ROBOCAD_SESSION_TOKEN", "").strip()
    if token:
        resp.set_cookie(
            key="robocad_session",
            value=token,
            httponly=True,
            samesite="strict",
            path="/",
        )
    return resp


if __name__ == "__main__":
    import socket

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as _s:
        if _s.connect_ex(("127.0.0.1", 18472)) == 0:
            print("[WARN] Port 18472 is already in use by another RoboCAD sidecar/desktop process.")
            print("[INFO] Close the old process first or open http://127.0.0.1:18472/health to verify.")
            raise SystemExit(0)
    print("[INFO] Starting RoboCAD Studio Engineering Sidecar v5.0 on http://127.0.0.1:18472")
    print("[INFO] Health check: http://127.0.0.1:18472/health")
    uvicorn.run(app, host="127.0.0.1", port=18472, log_level="info")
