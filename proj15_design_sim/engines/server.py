"""RoboCAD Studio Local Python Engineering Sidecar (FastAPI on 127.0.0.1:18472).

Exposes the 6-module v3.0 architecture:
  Tab 1: Part Studio & DFM (3D Print + 2D Laser/CNC Cut, ISO Fasteners, DFM, DXF/STL/STEP/3MF)
  Tab 2: Assembly Engine & Smart Hardware Registry (Mate Connectors, CoM/Support Polygon, Templates)
  Tab 3: Unified Sim Core (MuJoCo Locomotion, Controllers, Battery Voltage Sag, Calibration)
  Tab 4: Environment, Loads & FEA (Orthotropic Stress, Print Orientation, Fatigue S-N, Thermal Tg)
  Tab 5: Slicer CLI Bridge, A/B Snapshots & HTML/PDF Technical Report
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
from engines.assembly_engine.mjcf_loader import load_official_microduck
from engines.cache_manager import ContentAddressableCache
from engines.cad_kernel.feature_engine import evaluate_feature_tree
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
    apply_print_orientation,
    export_mesh_and_physics,
    export_part_file,
    extract_2d_cutting_profile,
    pack_mesh_binary,
)
from engines.cad_kernel.standards import (
    ISO_METRIC_FASTENERS,
    MANUFACTURING_PROCESSES,
    build_fastener_placements,
    resolve_hole_spec,
    run_dfm_validation,
)
from engines.cad_kernel.wizards import build_wizard_part_with_meta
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
FASTENERS_FILE = BASE_DIR / "library" / "fasteners" / "fastener_catalog.json"
PARTS_DIR = BASE_DIR / "library" / "parts"
TEMPLATES_DIR = BASE_DIR / "plugins" / "templates"
WORKSPACE_DIR = BASE_DIR / "workspace"
PROJECTS_DIR = WORKSPACE_DIR / "projects"
SNAPSHOTS_DIR = WORKSPACE_DIR / "snapshots"
REPORTS_DIR = WORKSPACE_DIR / "reports"
EXPORTS_DIR = WORKSPACE_DIR / "exports"
CACHE_DIR = WORKSPACE_DIR / ".cache"

cache = ContentAddressableCache(cache_dir=CACHE_DIR, max_memory_entries=128)

app = FastAPI(title="RoboCAD Studio Engineering Sidecar", version="3.0.0")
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
        "version": "3.5.0",
        "capabilities": [
            "build_model",
            "hole_wizard",
            "revolve_boss",
            "dxf_export",
            "library_crud",
            "hardware_crud",
            "import_3d",
            "projects_crud",
            "mjcf_templates",
        ],
        "cache": cache.stats(),
    }


# ---------- Multi-Drawing Project Storage (Tab 1 & Tab 2 Saved Drawings) ----------


class SaveProjectRequest(BaseModel):
    id: str | None = None
    name: str
    kind: str = "project"  # "project" (full multi-part) or "single_part"
    document: dict[str, Any]


@app.get("/api/projects")
def list_saved_projects() -> dict[str, Any]:
    PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    items: list[dict[str, Any]] = []
    for path in sorted(PROJECTS_DIR.glob("*.robocad.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            parts_list = data.get("parts") or []
            asm_list = data.get("assemblyItems") or []
            tb = data.get("titleBlock") or {}
            items.append(
                {
                    "id": path.name.replace(".robocad.json", ""),
                    "name": data.get("project_name") or tb.get("drawingTitle") or path.stem,
                    "drawing_code": tb.get("drawingCode", ""),
                    "kind": data.get("kind", "project"),
                    "part_count": len(parts_list),
                    "assembly_count": len(asm_list),
                    "unit": data.get("unit", "mm"),
                    "saved_at": data.get("saved_at", ""),
                }
            )
        except (OSError, json.JSONDecodeError):
            continue
    return {"projects": items}


@app.post("/api/projects")
def save_project_to_disk(req: SaveProjectRequest) -> dict[str, Any]:
    import datetime
    import re

    PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    raw_id = req.id or req.name
    safe_id = re.sub(r"[^a-zA-Z0-9_-]+", "_", raw_id.strip()).strip("_").lower()
    if not safe_id:
        safe_id = f"drawing_{int(datetime.datetime.now().timestamp())}"

    saved_at = datetime.datetime.now().isoformat(timespec="seconds")
    payload = {
        **req.document,
        "format": "robocad-studio-project",
        "version": "3.5",
        "project_id": safe_id,
        "project_name": req.name.strip() or safe_id,
        "kind": req.kind,
        "saved_at": saved_at,
    }
    out_path = PROJECTS_DIR / f"{safe_id}.robocad.json"
    out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    return {
        "id": safe_id,
        "name": payload["project_name"],
        "kind": req.kind,
        "saved_at": saved_at,
        "path": str(out_path),
    }


@app.get("/api/projects/{project_id}")
def load_project_from_disk(project_id: str) -> dict[str, Any]:
    safe_id = "".join(ch for ch in project_id if ch.isalnum() or ch in ("_", "-"))
    path = PROJECTS_DIR / f"{safe_id}.robocad.json"
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Không tìm thấy bản vẽ: {project_id}")
    return json.loads(path.read_text(encoding="utf-8"))


@app.delete("/api/projects/{project_id}")
def delete_project_from_disk(project_id: str) -> dict[str, Any]:
    safe_id = "".join(ch for ch in project_id if ch.isalnum() or ch in ("_", "-"))
    path = PROJECTS_DIR / f"{safe_id}.robocad.json"
    if not path.exists():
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
        raw_part, iso_holes, primary_t, feature_log = evaluate_feature_tree(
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
        return data

    result, hit, key = cache.get_or_compute("custom_cad_v3", payload, compute, persist=False)
    return {**result, "cache": {"hit": hit, "key": key, **cache.stats()}}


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


# ---------- Tab 4: FEA, Print Orientation Advisor, Fatigue & Thermal ----------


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


if __name__ == "__main__":
    print("[INFO] Starting RoboCAD Studio Engineering Sidecar v3.1 on http://127.0.0.1:18472")
    uvicorn.run(app, host="127.0.0.1", port=18472, log_level="warning")
