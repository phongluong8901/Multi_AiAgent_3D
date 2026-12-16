"""Smart Hardware Registry geometry builder and STEP loader.

Loads `.part.json` manifests from `library/parts/`. If the referenced `.step`
file exists in `library/parts/step/`, imports it directly; otherwise generates
an accurate parametric B-Rep representation (with mounting holes / output shaft)
and optionally saves it as a real `.step` file.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import build123d as bd

from .parametric_cad import export_mesh_and_physics


def load_hardware_registry(parts_dir: Path) -> dict[str, dict[str, Any]]:
    """Read all `.part.json` files from the Smart Hardware Registry."""
    registry: dict[str, dict[str, Any]] = {}
    if not parts_dir.exists():
        return registry
    for path in sorted(parts_dir.glob("*.part.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            part_id = data.get("id") or path.stem.replace(".part", "")
            data["id"] = part_id
            data["_manifest_path"] = str(path)
            step_name = data.get("step_file", f"{part_id}.step")
            step_path = parts_dir / "step" / step_name
            data["step_exists"] = step_path.exists()
            registry[part_id] = data
        except (OSError, json.JSONDecodeError):
            continue
    return registry


def build_hardware_part_shape(manifest: dict[str, Any], parts_dir: Path) -> bd.Shape:
    """Build or import a B-Rep solid for a Smart Hardware Registry component."""
    part_id = manifest["id"]
    step_name = manifest.get("step_file", f"{part_id}.step")
    step_path = parts_dir / "step" / step_name
    if step_path.exists():
        try:
            return bd.import_step(str(step_path))
        except Exception:
            pass

    dims = manifest.get("dimensions_mm", {})
    length = float(dims.get("length", 40.0))
    width = float(dims.get("width", 25.0))
    height = float(dims.get("height", 15.0))
    category = manifest.get("category", "generic")

    with bd.BuildPart() as builder:
        if category == "wheel" or category == "bearing":
            outer_r = length / 2.0
            bd.Cylinder(radius=outer_r, height=width)
            bore_r = float(dims.get("bore_mm", 8.0)) / 2.0
            if bore_r > 0.5 and bore_r < outer_r - 1.0:
                bd.Hole(radius=bore_r)
        elif category == "motor":
            # Cylindrical DC gearmotor body + output shaft along +X
            radius = min(width, height) / 2.0
            with bd.Locations((0, 0, 0)):
                bd.Cylinder(radius=radius, height=length, rotation=(0, 90, 0))
            shaft_len = float(dims.get("shaft_length_mm", 12.0))
            shaft_r = float(dims.get("shaft_diameter_mm", 4.0)) / 2.0
            with bd.Locations((length / 2.0 + shaft_len / 2.0, 0, 0)):
                bd.Cylinder(radius=shaft_r, height=shaft_len, rotation=(0, 90, 0))
        elif category == "actuator":
            # Servo housing + top horn/shaft boss
            bd.Box(length, width, height)
            shaft = next(
                (
                    mc
                    for mc in manifest.get("mate_connectors", [])
                    if mc.get("joint_type") == "revolute" or mc.get("name") == "shaft_axis"
                ),
                None,
            )
            sx = float(shaft["pos_mm"][0]) if shaft else length * 0.22
            sy = float(shaft["pos_mm"][1]) if shaft else 0.0
            with bd.Locations((sx, sy, height / 2.0 + 3.0)):
                bd.Cylinder(radius=3.5, height=6.0)
        elif category == "board":
            # PCB slab + MCU shield + USB port block
            pcb_t = 1.6
            bd.Box(length, width, pcb_t)
            with bd.Locations((length * 0.12, 0, pcb_t / 2.0 + 2.2)):
                bd.Box(min(18.0, length * 0.35), min(16.0, width * 0.6), 4.4)
            with bd.Locations((-length / 2.0 + 3.0, 0, pcb_t / 2.0 + 1.5)):
                bd.Box(6.0, 8.0, 3.0)
            # Drill PCB mounting holes from mate_connectors
            hole_locs = [
                (float(mc["pos_mm"][0]), float(mc["pos_mm"][1]), 0.0)
                for mc in manifest.get("mate_connectors", [])
                if "hole" in mc.get("name", "")
            ]
            if hole_locs:
                with bd.Locations(*hole_locs):
                    bd.Hole(radius=1.3)
        elif category == "battery":
            # Dual-cell 18650 / LiPo pack with rounded vertical edges
            bd.Box(length, width, height)
            try:
                bd.fillet(builder.edges().filter_by(bd.Axis.X), radius=min(4.0, height * 0.2))
            except Exception:
                pass
        else:
            bd.Box(length, width, height)

    part = builder.part
    # Persist canonical .step file for reuse if step directory exists
    try:
        step_path.parent.mkdir(parents=True, exist_ok=True)
        bd.export_step(part, str(step_path))
    except Exception:
        pass
    return part


def get_hardware_part_preview(manifest: dict[str, Any], parts_dir: Path) -> dict[str, Any]:
    """Build mesh + override physics with datasheet mass/CoM from manifest."""
    shape = build_hardware_part_shape(manifest, parts_dir)
    result = export_mesh_and_physics(shape, density_g_cm3=1.5, is_solid_metal=True)
    datasheet_phys = manifest.get("physics", {})
    if "mass_kg" in datasheet_phys:
        result["physics"]["mass_kg"] = float(datasheet_phys["mass_kg"])
    if "com_mm" in datasheet_phys:
        result["physics"]["com_mm"] = [float(x) for x in datasheet_phys["com_mm"]]
    result["manifest"] = manifest
    return result
