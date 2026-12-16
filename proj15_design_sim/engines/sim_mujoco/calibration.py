"""Real-to-Sim Calibration Engine.

Ingests real-world scale mass (grams) and/or measured incline slip angle (degrees)
to automatically calibrate material mass factors and sliding friction in
`library/materials/3d_print_profiles.json`.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any


def calibrate_material_profile(
    materials_path: Path,
    material_id: str,
    simulated_mass_g: float | None = None,
    measured_mass_g: float | None = None,
    measured_slip_angle_deg: float | None = None,
    measured_friction_mu: float | None = None,
) -> dict[str, Any]:
    """Update a material's calibration_mass_factor and/or friction_sliding on disk."""
    materials = json.loads(materials_path.read_text(encoding="utf-8"))
    if material_id not in materials:
        raise KeyError(f"Unknown material_id: {material_id}")

    mat = materials[material_id]
    old_mass_factor = float(mat.get("calibration_mass_factor", 1.0))
    old_friction = float(mat.get("friction_sliding", 0.35))

    new_mass_factor = old_mass_factor
    if simulated_mass_g and measured_mass_g and simulated_mass_g > 0.1 and measured_mass_g > 0.1:
        ratio = measured_mass_g / simulated_mass_g
        new_mass_factor = round(max(0.5, min(1.8, old_mass_factor * ratio)), 4)
        mat["calibration_mass_factor"] = new_mass_factor

    new_friction = old_friction
    if measured_friction_mu is not None and measured_friction_mu > 0.01:
        new_friction = round(max(0.05, min(1.5, float(measured_friction_mu))), 4)
        mat["friction_sliding"] = new_friction
    elif measured_slip_angle_deg is not None and 1.0 <= measured_slip_angle_deg <= 65.0:
        new_friction = round(math.tan(math.radians(float(measured_slip_angle_deg))), 4)
        mat["friction_sliding"] = new_friction

    materials[material_id] = mat
    materials_path.write_text(json.dumps(materials, indent=2), encoding="utf-8")

    return {
        "material_id": material_id,
        "previous": {
            "calibration_mass_factor": old_mass_factor,
            "friction_sliding": old_friction,
        },
        "updated": {
            "calibration_mass_factor": new_mass_factor,
            "friction_sliding": new_friction,
        },
        "profile": mat,
    }
