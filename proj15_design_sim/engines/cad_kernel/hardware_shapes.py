"""Smart Hardware Registry geometry builder, STEP/STL importer & datasheet B-Rep models.

Loads `.part.json` manifests from `library/parts/`.
- If the manifest references an imported external `.step`/`.stp`/`.stl` CAD model in
  `library/parts/step/`, imports it directly via OpenCascade (`build123d`) so real
  manufacturer CAD files (GrabCAD, TraceParts, McMaster-Carr, KiCad, Waveshare, etc.)
  render with 100% fidelity.
- Otherwise builds an accurate multi-body datasheet B-Rep solid (PCB + chips/ports +
  real mounting holes, NEMA 17 square body + collar + 31x31mm M3 pattern, N20 gearbox,
  HC-SR04 twin transducers, RPLIDAR turret, 2020 T-slot aluminum extrusion, L-brackets).
"""

from __future__ import annotations

import base64
import json
import re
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
            data.setdefault("source_type", "datasheet_parametric")
            registry[part_id] = data
        except (OSError, json.JSONDecodeError):
            continue
    return registry


def _import_cad_file(cad_path: Path) -> bd.Shape:
    """Load an external .step/.stp/.stl file via OpenCascade and center its bbox at origin."""
    ext = cad_path.suffix.lower()
    if ext in (".step", ".stp"):
        shape = bd.import_step(str(cad_path))
    elif ext == ".stl":
        shape = bd.import_stl(str(cad_path))
    else:
        raise ValueError(f"Định dạng CAD không hỗ trợ: {ext} (chỉ hỗ trợ .step, .stp, .stl)")

    bb = shape.bounding_box()
    cx = (bb.min.X + bb.max.X) / 2.0
    cy = (bb.min.Y + bb.max.Y) / 2.0
    cz = (bb.min.Z + bb.max.Z) / 2.0
    return shape.locate(bd.Location((-cx, -cy, -cz)))


def import_external_cad_part(
    *,
    parts_dir: Path,
    filename: str,
    content_base64: str,
    name: str,
    category: str = "board",
    mass_g: float = 25.0,
    heat_w: float = 0.0,
    unit_price_usd: float = 0.0,
    datasheet_source: str = "Nhập từ file CAD 3D ngoài",
) -> dict[str, Any]:
    """Decode an uploaded .STEP/.STP/.STL file, measure exact bbox via OpenCascade,
    persist manifest + CAD file into library/parts/, and return manifest + mesh."""
    ext = Path(filename).suffix.lower()
    if ext not in (".step", ".stp", ".stl"):
        raise ValueError("Chỉ hỗ trợ nhập file 3D định dạng .STEP, .STP hoặc .STL")

    raw_bytes = base64.b64decode(content_base64)
    if len(raw_bytes) < 16:
        raise ValueError("File 3D rỗng hoặc bị hỏng")

    stem_clean = re.sub(r"[^a-zA-Z0-9_-]+", "_", Path(filename).stem).strip("_").lower()
    if not stem_clean:
        stem_clean = "imported_part"
    part_id = f"imp_{stem_clean}"

    step_dir = parts_dir / "step"
    step_dir.mkdir(parents=True, exist_ok=True)
    cad_filename = f"{part_id}{ext}"
    cad_path = step_dir / cad_filename
    cad_path.write_bytes(raw_bytes)

    try:
        shape = _import_cad_file(cad_path)
    except Exception as exc:
        cad_path.unlink(missing_ok=True)
        raise ValueError(f"OpenCascade không đọc được file {filename}: {exc}") from exc

    bb = shape.bounding_box()
    length = round(max(0.5, float(bb.size.X)), 2)
    width = round(max(0.5, float(bb.size.Y)), 2)
    height = round(max(0.5, float(bb.size.Z)), 2)

    manifest = {
        "id": part_id,
        "name": name.strip() or Path(filename).stem,
        "category": category,
        "source_type": "imported_cad",
        "datasheet_source": datasheet_source,
        "step_file": cad_filename,
        "unit_price_usd": float(unit_price_usd),
        "dimensions_mm": {"length": length, "width": width, "height": height},
        "physics": {
            "mass_kg": round(max(0.001, float(mass_g) / 1000.0), 5),
            "com_mm": [0.0, 0.0, 0.0],
        },
        "electrical_thermal": {"heat_dissipation_w": float(heat_w)},
        "mate_connectors": [],
    }
    manifest_path = parts_dir / f"{part_id}.part.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    mesh_result = export_mesh_and_physics(shape, density_g_cm3=1.5, is_solid_metal=True)
    mesh_result["physics"]["mass_kg"] = manifest["physics"]["mass_kg"]
    mesh_result["physics"]["com_mm"] = [0.0, 0.0, 0.0]
    mesh_result["manifest"] = {**manifest, "step_exists": True}
    return mesh_result


def build_hardware_part_shape(manifest: dict[str, Any], parts_dir: Path) -> bd.Shape:
    """Build or import a B-Rep solid for a Smart Hardware Registry component."""
    part_id = manifest["id"]
    step_name = manifest.get("step_file", f"{part_id}.step")
    step_path = parts_dir / "step" / step_name
    if step_path.exists():
        try:
            if manifest.get("source_type") == "imported_cad":
                return _import_cad_file(step_path)
            if step_path.suffix.lower() in (".step", ".stp"):
                return bd.import_step(str(step_path))
            if step_path.suffix.lower() == ".stl":
                return _import_cad_file(step_path)
        except Exception:
            pass

    dims = manifest.get("dimensions_mm", {})
    length = float(dims.get("length", 40.0))
    width = float(dims.get("width", 25.0))
    height = float(dims.get("height", 15.0))
    category = manifest.get("category", "generic")
    pid = part_id.lower()

    with bd.BuildPart() as builder:
        if category in ("wheel", "bearing"):
            if "caster" in pid:
                # Real Ball Caster: oval mounting flange (top) + cylindrical housing cup + steel ball sphere (bottom)
                ball_r = 9.5
                with bd.Locations((0, 0, height / 2.0 - 1.5)):
                    bd.Box(length, width * 0.72, 3.0)
                with bd.Locations((0, 0, height / 2.0 - 9.0)):
                    bd.Cylinder(radius=11.5, height=13.0)
                with bd.Locations((0, 0, -height / 2.0 + ball_r)):
                    bd.Sphere(radius=ball_r)
            elif "mecanum" in pid:
                # Mecanum wheel hub + side plates
                outer_r = length / 2.0
                bd.Cylinder(radius=outer_r * 0.78, height=width * 0.85, rotation=(90, 0, 0))
                bore_r = float(dims.get("bore_mm", 6.0)) / 2.0
                if bore_r > 0.5:
                    bd.Cylinder(radius=bore_r, height=width + 2.0, rotation=(90, 0, 0), mode=bd.Mode.SUBTRACT)
            else:
                outer_r = length / 2.0
                bd.Cylinder(radius=outer_r, height=width, rotation=(90, 0, 0) if category == "wheel" else (0, 0, 0))
                bore_r = float(dims.get("bore_mm", 8.0)) / 2.0
                if 0.5 < bore_r < outer_r - 1.0:
                    bd.Cylinder(radius=bore_r, height=width + 2.0, rotation=(90, 0, 0) if category == "wheel" else (0, 0, 0), mode=bd.Mode.SUBTRACT)

        elif category == "motor":
            if "nema" in pid or "stepper" in pid:
                # True square NEMA 17: 42.3 x 42.3 x 40.0 mm + Ø22mm pilot collar + Ø5x22mm shaft
                bd.Box(length, width, height)
                collar_r = float(dims.get("pilot_diameter_mm", 22.0)) / 2.0
                with bd.Locations((0, 0, height / 2.0 + 1.0)):
                    bd.Cylinder(radius=min(collar_r, min(length, width) * 0.4), height=2.0)
                shaft_len = float(dims.get("shaft_length_mm", 22.0))
                shaft_r = float(dims.get("shaft_diameter_mm", 5.0)) / 2.0
                with bd.Locations((0, 0, height / 2.0 + 2.0 + shaft_len / 2.0)):
                    bd.Cylinder(radius=shaft_r, height=shaft_len)
                # 4x M3 faceplate tapped holes (31 x 31 mm)
                hole_locs = [
                    (float(mc["pos_mm"][0]), float(mc["pos_mm"][1]), height / 2.0)
                    for mc in manifest.get("mate_connectors", [])
                    if "mount" in mc.get("name", "")
                ]
                if hole_locs:
                    with bd.Locations(*hole_locs):
                        bd.Hole(radius=1.5, depth=5.0)
            elif "n20" in pid:
                # True N20 Micro Gearmotor: rectangular brass gearbox + D-profile motor body + Ø3mm shaft
                gb_len = 9.0
                motor_len = max(10.0, length - gb_len)
                with bd.Locations((-gb_len / 2.0, 0, 0)):
                    bd.Box(motor_len, width, height)
                with bd.Locations((motor_len / 2.0, 0, 0)):
                    bd.Box(gb_len, width, height)
                shaft_len = float(dims.get("shaft_length_mm", 10.0))
                shaft_r = float(dims.get("shaft_diameter_mm", 3.0)) / 2.0
                with bd.Locations((length / 2.0 + shaft_len / 2.0, 0, 0)):
                    bd.Cylinder(radius=shaft_r, height=shaft_len, rotation=(0, 90, 0))
            else:
                # Cylindrical DC gearmotor (JGA25-370) + output shaft along +X
                radius = min(width, height) / 2.0
                with bd.Locations((0, 0, 0)):
                    bd.Cylinder(radius=radius, height=length, rotation=(0, 90, 0))
                shaft_len = float(dims.get("shaft_length_mm", 12.0))
                shaft_r = float(dims.get("shaft_diameter_mm", 4.0)) / 2.0
                with bd.Locations((length / 2.0 + shaft_len / 2.0, 0, 0)):
                    bd.Cylinder(radius=shaft_r, height=shaft_len, rotation=(0, 90, 0))

        elif category == "actuator":
            # Servo main housing + mounting ears/flanges + output spline shaft
            body_l = length * 0.88 if "sg90" in pid else length
            bd.Box(body_l, width, height)
            flange_l = float(dims.get("flange_length_mm", length + 10.0))
            flange_z = height * 0.22
            with bd.Locations((0, 0, flange_z)):
                bd.Box(flange_l, width, 2.5)
            shaft = next(
                (
                    mc
                    for mc in manifest.get("mate_connectors", [])
                    if mc.get("joint_type") == "revolute" or mc.get("name") == "shaft_axis"
                ),
                None,
            )
            sx = float(shaft["pos_mm"][0]) if shaft else body_l * 0.22
            sy = float(shaft["pos_mm"][1]) if shaft else 0.0
            with bd.Locations((sx, sy, height / 2.0 + 3.0)):
                bd.Cylinder(radius=min(3.5, width * 0.25), height=6.0)

        elif category == "sensor":
            if "hcsr04" in pid:
                # HC-SR04 PCB (45x20x1.6) + twin Ø16mm ultrasonic transducers spaced 26mm apart
                bd.Box(length, 1.6, width)
                for sx in (-13.0, 13.0):
                    with bd.Locations((sx, 1.6 / 2.0 + 6.0, 0)):
                        bd.Cylinder(radius=8.0, height=12.0, rotation=(90, 0, 0))
            elif "rplidar" in pid:
                # RPLIDAR A1 base + Ø55.7mm rotating cylindrical turret
                base_h = 20.0
                turret_h = max(10.0, height - base_h)
                with bd.Locations((0, 0, -height / 2.0 + base_h / 2.0)):
                    bd.Box(length, width, base_h)
                with bd.Locations((-length * 0.1, 0, -height / 2.0 + base_h + turret_h / 2.0)):
                    bd.Cylinder(radius=27.85, height=turret_h)
            elif "camera" in pid:
                # Pi Camera PCB + lens housing + circular barrel
                bd.Box(length, width, 1.6)
                with bd.Locations((0, 0, 1.6 / 2.0 + 3.0)):
                    bd.Box(8.5, 8.5, 6.0)
                with bd.Locations((0, 0, 1.6 / 2.0 + 6.5)):
                    bd.Cylinder(radius=3.5, height=3.0)
            else:
                # Generic IMU / ToF breakout PCB + chip
                bd.Box(length, width, 1.6)
                with bd.Locations((0, 0, 1.6 / 2.0 + 0.8)):
                    bd.Box(min(6.0, length * 0.3), min(6.0, width * 0.3), 1.6)

        elif category == "driver":
            # Motor driver PCB + finned heatsink block (L298N) + screw terminals
            pcb_t = 1.6
            bd.Box(length, width, pcb_t)
            if "l298" in pid:
                with bd.Locations((0, width * 0.15, pcb_t / 2.0 + (height - pcb_t) / 2.0)):
                    bd.Box(24.0, 14.0, height - pcb_t)
                for tx in (-length * 0.38, length * 0.38):
                    with bd.Locations((tx, -width * 0.1, pcb_t / 2.0 + 5.0)):
                        bd.Box(8.0, 14.0, 10.0)
            else:
                with bd.Locations((0, 0, pcb_t / 2.0 + 1.5)):
                    bd.Box(length * 0.4, width * 0.4, 3.0)
            hole_locs = [
                (float(mc["pos_mm"][0]), float(mc["pos_mm"][1]), 0.0)
                for mc in manifest.get("mate_connectors", [])
                if "hole" in mc.get("name", "")
            ]
            if hole_locs:
                with bd.Locations(*hole_locs):
                    bd.Hole(radius=1.6)

        elif category == "frame":
            if "2020" in pid:
                # True 2020 Aluminum Extrusion profile with 4 T-slots + Ø5mm center bore
                bd.Box(length, width, height)
                slot_w = 6.0
                slot_d = 5.0
                # Cut 4 side slots along X
                for sy in (width / 2.0 - slot_d / 2.0, -(width / 2.0 - slot_d / 2.0)):
                    with bd.Locations((0, sy, 0)):
                        bd.Box(length + 1.0, slot_d, slot_w, mode=bd.Mode.SUBTRACT)
                for sz in (height / 2.0 - slot_d / 2.0, -(height / 2.0 - slot_d / 2.0)):
                    with bd.Locations((0, 0, sz)):
                        bd.Box(length + 1.0, slot_w, slot_d, mode=bd.Mode.SUBTRACT)
                with bd.Locations((0, 0, 0)):
                    bd.Cylinder(radius=2.5, height=length + 1.0, rotation=(0, 90, 0), mode=bd.Mode.SUBTRACT)
            else:
                # True L-bracket for NEMA 17 / JGA25 motor mounting
                t = 3.0
                with bd.Locations((0, 0, -height / 2.0 + t / 2.0)):
                    bd.Box(length, width, t)
                with bd.Locations((-length / 2.0 + t / 2.0, 0, 0)):
                    bd.Box(t, width, height)
                # Pilot bore in upright wall
                bore_r = 11.2 if "nema17" in pid else 6.0
                with bd.Locations((-length / 2.0 + t / 2.0, 0, 4.0)):
                    bd.Cylinder(radius=bore_r, height=t + 4.0, rotation=(0, 90, 0), mode=bd.Mode.SUBTRACT)

        elif category == "board":
            # Detailed PCB slab + SoC/heatsink + USB/Ethernet ports + drilled mounting holes
            pcb_t = 1.6
            bd.Box(length, width, pcb_t)
            comp_h = max(3.0, min(14.0, height - pcb_t))
            with bd.Locations((length * 0.05, 0, pcb_t / 2.0 + min(4.5, comp_h * 0.45))):
                bd.Box(min(20.0, length * 0.34), min(18.0, width * 0.5), min(9.0, comp_h * 0.9))
            # Edge USB / Ethernet ports
            with bd.Locations((-length / 2.0 + 5.0, 0, pcb_t / 2.0 + min(4.0, comp_h * 0.4))):
                bd.Box(10.0, min(12.0, width * 0.45), min(8.0, comp_h * 0.8))
            if length >= 52.0 and width >= 45.0:
                # Add RJ45 + USB port blocks for SBCs (Orange Pi / RPi / Jetson)
                with bd.Locations((length / 2.0 - 8.0, width * 0.22, pcb_t / 2.0 + min(6.5, comp_h * 0.5))):
                    bd.Box(16.0, 15.0, min(13.0, comp_h))
            hole_locs = [
                (float(mc["pos_mm"][0]), float(mc["pos_mm"][1]), 0.0)
                for mc in manifest.get("mate_connectors", [])
                if "hole" in mc.get("name", "")
            ]
            if hole_locs:
                with bd.Locations(*hole_locs):
                    bd.Hole(radius=1.35)

        elif category == "battery":
            bd.Box(length, width, height)
            try:
                bd.fillet(builder.edges().filter_by(bd.Axis.X), radius=min(4.0, height * 0.2))
            except Exception:
                pass
        else:
            bd.Box(length, width, height)

    part = builder.part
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
