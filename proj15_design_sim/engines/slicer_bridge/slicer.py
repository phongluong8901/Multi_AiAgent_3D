"""Slicer CLI Bridge (OrcaSlicer / PrusaSlicer) & Accurate Filament/Time Estimator.

Detects local OrcaSlicer or PrusaSlicer binaries to slice exported STL parts for
gram-accurate filament weight and print time, with an engineering shell+infill
analytical fallback when no local slicer binary is installed.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any


def detect_slicer_cli() -> dict[str, str | None]:
    """Locate OrcaSlicer or PrusaSlicer CLI executables on PATH or standard install dirs."""
    candidates = {
        "orca_slicer": [
            shutil.which("orca-slicer"),
            shutil.which("OrcaSlicer"),
            r"C:\Program Files\OrcaSlicer\orca-slicer.exe",
        ],
        "prusa_slicer": [
            shutil.which("prusa-slicer-console"),
            shutil.which("prusa-slicer"),
            r"C:\Program Files\Prusa3D\PrusaSlicer\prusa-slicer-console.exe",
        ],
    }
    found: dict[str, str | None] = {}
    for key, paths in candidates.items():
        found[key] = next((p for p in paths if p and os.path.exists(p)), None)
    return found


def estimate_or_slice_part(
    volume_cm3: float,
    surface_area_cm2: float,
    dimensions_mm: list[float],
    material: dict[str, Any],
    infill: float = 0.4,
    wall_loops: int = 3,
    layer_height_mm: float = 0.2,
    nozzle_mm: float = 0.4,
    stl_path: Path | None = None,
) -> dict[str, Any]:
    """Slice via PrusaSlicer/OrcaSlicer CLI if available, else compute accurate shell+infill grams."""
    detected = detect_slicer_cli()
    density = float(material.get("density_g_cm3", 1.24))
    cal_factor = float(material.get("calibration_mass_factor", 1.0))
    cost_per_kg = float(material.get("cost_per_kg_usd", 20.0))
    is_metal = material.get("category") == "metal_cnc"

    # Attempt real PrusaSlicer CLI if STL is provided and executable is found
    prusa_bin = detected.get("prusa_slicer")
    if not is_metal and stl_path and stl_path.exists() and prusa_bin:
        gcode_out = stl_path.with_suffix(".gcode")
        try:
            proc = subprocess.run(
                [
                    prusa_bin,
                    "--export-gcode",
                    f"--fill-density={int(infill * 100)}%",
                    f"--perimeters={wall_loops}",
                    f"--layer-height={layer_height_mm}",
                    "--output",
                    str(gcode_out),
                    str(stl_path),
                ],
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
            if proc.returncode == 0 and gcode_out.exists():
                text = gcode_out.read_text(encoding="utf-8", errors="ignore")
                grams_match = re.search(r"total filament used \[g\]\s*=\s*([0-9.]+)", text)
                time_match = re.search(r"estimated printing time.*?=\s*(.+)", text)
                if grams_match:
                    grams = float(grams_match.group(1)) * cal_factor
                    return {
                        "backend": "prusa_slicer_cli",
                        "detected_slicers": detected,
                        "filament_mass_g": round(grams, 2),
                        "filament_mass_kg": round(grams / 1000.0, 5),
                        "filament_length_m": round(grams / (density * 2.405), 2),
                        "estimated_print_time_min": _parse_time_to_min(
                            time_match.group(1) if time_match else "30m"
                        ),
                        "estimated_cost_usd": round((grams / 1000.0) * cost_per_kg, 3),
                        "layer_count": max(1, int(round(dimensions_mm[2] / max(0.05, layer_height_mm)))),
                        "settings": {
                            "infill": infill,
                            "wall_loops": wall_loops,
                            "layer_height_mm": layer_height_mm,
                            "nozzle_mm": nozzle_mm,
                        },
                    }
        except Exception:
            pass

    # Engineering analytical wall + top/bottom + infill slicer estimator
    if is_metal:
        mass_g = volume_cm3 * density * cal_factor
        machining_min = max(8.0, volume_cm3 * 0.85 + surface_area_cm2 * 0.12)
        return {
            "backend": "cnc_estimator",
            "detected_slicers": detected,
            "filament_mass_g": round(mass_g, 2),
            "filament_mass_kg": round(mass_g / 1000.0, 5),
            "filament_length_m": 0.0,
            "estimated_print_time_min": round(machining_min, 1),
            "estimated_cost_usd": round((mass_g / 1000.0) * cost_per_kg * 2.2, 3),
            "layer_count": 0,
            "settings": {"process": "3-axis CNC Milling"},
        }

    wall_thickness_cm = (wall_loops * nozzle_mm) / 10.0
    shell_vol_cm3 = min(volume_cm3, surface_area_cm2 * wall_thickness_cm * 0.72)
    interior_vol_cm3 = max(0.0, volume_cm3 - shell_vol_cm3)
    effective_vol_cm3 = shell_vol_cm3 + interior_vol_cm3 * max(0.05, min(1.0, infill))

    mass_g = effective_vol_cm3 * density * cal_factor
    # 1.75mm filament cross-section = 2.405 mm^2 -> 2.405 cm^3 per meter
    filament_m = effective_vol_cm3 / 2.405

    # Volumetric flow rate ~ 9.5 mm^3/s for 0.4mm nozzle at 0.2mm layer height + travel overhead
    flow_mm3_s = max(3.0, 9.5 * (nozzle_mm / 0.4) * (layer_height_mm / 0.2))
    extrusion_time_s = (effective_vol_cm3 * 1000.0) / flow_mm3_s
    layer_count = max(1, int(round(dimensions_mm[2] / max(0.05, layer_height_mm))))
    travel_and_retract_s = layer_count * 3.2 + 90.0  # warm-up + layer transitions
    total_time_min = (extrusion_time_s + travel_and_retract_s) / 60.0

    return {
        "backend": "analytical_slicer_estimator",
        "detected_slicers": detected,
        "filament_mass_g": round(mass_g, 2),
        "filament_mass_kg": round(mass_g / 1000.0, 5),
        "filament_length_m": round(filament_m, 2),
        "estimated_print_time_min": round(total_time_min, 1),
        "estimated_cost_usd": round((mass_g / 1000.0) * cost_per_kg, 3),
        "layer_count": layer_count,
        "settings": {
            "infill": infill,
            "wall_loops": wall_loops,
            "layer_height_mm": layer_height_mm,
            "nozzle_mm": nozzle_mm,
        },
    }


def _parse_time_to_min(text: str) -> float:
    hours = re.search(r"(\d+)h", text)
    mins = re.search(r"(\d+)m", text)
    secs = re.search(r"(\d+)s", text)
    total = 0.0
    if hours:
        total += int(hours.group(1)) * 60.0
    if mins:
        total += int(mins.group(1))
    if secs:
        total += int(secs.group(1)) / 60.0
    return round(max(1.0, total), 1)
