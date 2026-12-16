"""RoboCAD Studio Local Python Engineering Sidecar (FastAPI on 127.0.0.1:18472).

Exposes all 5 architecture phases:
  1. Parametric CAD Kernel + 5 Wizards + Content-Addressable Cache + Binary/File Export
  2. Smart Hardware Registry + Assembly Mate Connector + CoM/Support Polygon + Templates
  3. MuJoCo Dynamics + Controller Plugins + Battery Voltage Sag + Drop Test + Calibration
  4. Orthotropic FEA + Auto Print-Orientation Advisor + S-N Fatigue + Thermal Tg Analysis
  5. Slicer CLI Bridge + A/B Snapshots Comparison + Automated HTML Technical Report
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field
import uvicorn

# Ensure project root is importable for `plugins.*` and `engines.*`
ENGINES_DIR = Path(__file__).resolve().parent
BASE_DIR = ENGINES_DIR.parent
for p in (str(BASE_DIR), str(ENGINES_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from engines.assembly_engine.mate_system import (
    analyze_assembly,
    generate_pcb_standoffs,
    load_robot_templates,
)
from engines.cache_manager import ContentAddressableCache
from engines.cad_kernel.hardware_shapes import (
    get_hardware_part_preview,
    load_hardware_registry,
)
from engines.cad_kernel.parametric_cad import (
    apply_print_orientation,
    build_sample_plate,
    export_mesh_and_physics,
    export_part_file,
    pack_mesh_binary,
)
from engines.cad_kernel.wizards import build_wizard_part
from engines.fea_calculix.fea_solver import run_fea_and_thermal_analysis
from engines.report_exporter import (
    compare_snapshots,
    generate_html_report,
    list_snapshots,
    save_snapshot,
)
from engines.sim_mujoco.calibration import calibrate_material_profile
from engines.sim_mujoco.simulator import run_mujoco_simulation
from engines.slicer_bridge.slicer import estimate_or_slice_part

MATERIALS_FILE = BASE_DIR / "library" / "materials" / "3d_print_profiles.json"
PARTS_DIR = BASE_DIR / "library" / "parts"
TEMPLATES_DIR = BASE_DIR / "plugins" / "templates"
WORKSPACE_DIR = BASE_DIR / "workspace"
SNAPSHOTS_DIR = WORKSPACE_DIR / "snapshots"
REPORTS_DIR = WORKSPACE_DIR / "reports"
EXPORTS_DIR = WORKSPACE_DIR / "exports"
CACHE_DIR = WORKSPACE_DIR / ".cache"

cache = ContentAddressableCache(cache_dir=CACHE_DIR, max_memory_entries=128)

app = FastAPI(title="RoboCAD Studio Engineering Sidecar", version="2.3.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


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
    apply_tolerance: bool = False
    orientation: str = "XY"


class ExportRequest(BaseModel):
    wizard_type: str = "plate"
    params: dict[str, Any] = Field(default_factory=dict)
    material_id: str = "PLA_Standard"
    format: str = "stl"
    apply_tolerance: bool = True
    orientation: str = "XY"
    filename: str = "robocad_part"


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
    controller: str | None = None
    duration_s: float = 2.0
    gravity_z: float = -9.81
    surface_friction: float = 0.85
    air_density: float = 1.225
    drop_height_m: float = 0.0
    onnx_model_path: str | None = None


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


# ---------- Helper ----------


def _generate_cached_part(
    wizard_type: str,
    params: dict[str, Any],
    material_id: str,
    infill: float,
    apply_tolerance: bool,
    orientation: str,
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
        "cal_mass": mat.get("calibration_mass_factor", 1.0),
    }

    def compute() -> dict[str, Any]:
        is_metal = mat.get("category") == "metal_cnc"
        tol = float(mat.get("tolerance_hole_mm", 0.0)) if apply_tolerance else 0.0
        part = build_wizard_part(wizard_type, params, hole_tolerance_mm=tol)
        part = apply_print_orientation(part, orientation)
        data = export_mesh_and_physics(
            part,
            density_g_cm3=float(mat["density_g_cm3"]),
            infill=infill,
            is_solid_metal=is_metal,
            calibration_mass_factor=float(mat.get("calibration_mass_factor", 1.0)),
        )
        data["material_id"] = material_id
        data["wizard_type"] = wizard_type
        data["orientation"] = orientation.upper()
        data["applied_tolerance_mm"] = tol
        return data

    result, hit, key = cache.get_or_compute("cad_wizard", payload, compute, persist=False)
    return {**result, "cache": {"hit": hit, "key": key, **cache.stats()}}


# ---------- Phase 1: Health, Materials, CAD & Wizards ----------


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ready",
        "version": "2.3.0",
        "cache": cache.stats(),
    }


@app.get("/api/materials")
def get_materials() -> dict[str, Any]:
    return _load_materials()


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
    )
    binary_buf = pack_mesh_binary(data)
    return Response(content=binary_buf, media_type="application/octet-stream")


@app.post("/api/cad/export")
def export_cad_part(req: ExportRequest) -> dict[str, Any]:
    materials = _load_materials()
    mat = materials.get(req.material_id, materials["PLA_Standard"])
    tol = float(mat.get("tolerance_hole_mm", 0.0)) if req.apply_tolerance else 0.0
    part = build_wizard_part(req.wizard_type, req.params, hole_tolerance_mm=tol)
    fmt = req.format.lower().lstrip(".")
    safe_name = "".join(ch for ch in req.filename if ch.isalnum() or ch in ("_", "-")) or "part"
    out_path = EXPORTS_DIR / f"{safe_name}_{req.orientation.upper()}.{fmt}"
    export_part_file(part, out_path, fmt=fmt, orientation=req.orientation)
    return {
        "status": "exported",
        "format": fmt,
        "orientation": req.orientation.upper(),
        "applied_tolerance_mm": tol,
        "path": str(out_path),
        "size_bytes": out_path.stat().st_size,
    }


# ---------- Phase 2: Smart Hardware Registry, Assembly & Templates ----------


@app.get("/api/registry/parts")
def list_registry_parts() -> dict[str, Any]:
    return {"parts": list(load_hardware_registry(PARTS_DIR).values())}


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


# ---------- Phase 3: MuJoCo Simulation & Real-to-Sim Calibration ----------


@app.post("/api/sim/run")
def run_sim(req: SimulationRequest) -> dict[str, Any]:
    registry = load_hardware_registry(PARTS_DIR)
    assembly = req.assembly
    if assembly is None:
        templates = load_robot_templates(TEMPLATES_DIR)
        tid = req.template_id or "4_wheel_rover"
        if tid not in templates:
            raise HTTPException(status_code=404, detail=f"Template not found: {tid}")
        assembly = templates[tid]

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
    )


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


# ---------- Phase 4: FEA, Print Orientation Advisor, Fatigue & Thermal ----------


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


# ---------- Phase 5: Slicer CLI, A/B Snapshots & Technical Report ----------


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


if __name__ == "__main__":
    print("[INFO] Starting RoboCAD Studio Engineering Sidecar on http://127.0.0.1:18472")
    uvicorn.run(app, host="127.0.0.1", port=18472, log_level="warning")
