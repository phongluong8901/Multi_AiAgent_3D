"""3-Axis CNC CAM G-Code Generator (GRBL / Fanuc .nc) for RoboCAD Studio Tab 2."""

from __future__ import annotations

import math
from typing import Any

CNC_MATERIALS: dict[str, dict[str, Any]] = {
    "alu_6061": {"label": "Nhôm 6061-T6", "max_feed": 800.0, "default_rpm": 14000, "default_stepdown": 0.6, "chipload_mm": 0.03},
    "pom_delrin": {"label": "Nhựa POM / Delrin", "max_feed": 1500.0, "default_rpm": 12000, "default_stepdown": 1.8, "chipload_mm": 0.06},
    "carbon_fr4": {"label": "Carbon Fiber / FR4", "max_feed": 900.0, "default_rpm": 16000, "default_stepdown": 0.8, "chipload_mm": 0.025},
    "plywood": {"label": "Gỗ Plywood / MDF", "max_feed": 2000.0, "default_rpm": 16000, "default_stepdown": 2.5, "chipload_mm": 0.08},
}


def generate_cnc_gcode(
    *,
    length_mm: float = 100.0,
    width_mm: float = 60.0,
    thickness_mm: float = 4.0,
    holes: list[dict[str, Any]] | None = None,
    tool_dia_mm: float = 3.0,
    flutes: int = 2,
    material: str = "alu_6061",
    spindle_rpm: int | None = None,
    feed_mm_min: float | None = None,
    stepdown_mm: float | None = None,
    plunge_mm_min: float = 160.0,
    safe_z_mm: float = 6.0,
    include_tabs: bool = True,
    part_name: str = "robocad_part",
) -> dict[str, Any]:
    """Generate production-ready GRBL/Fanuc 3-axis CNC milling G-code (.nc)."""
    mat = CNC_MATERIALS.get(material, CNC_MATERIALS["alu_6061"])
    lx = max(5.0, float(length_mm))
    ly = max(5.0, float(width_mm))
    thick = max(0.5, min(60.0, float(thickness_mm)))
    td = max(1.0, min(16.0, float(tool_dia_mm)))
    rpm = int(spindle_rpm or mat["default_rpm"])
    step = max(0.2, min(thick, float(stepdown_mm or mat["default_stepdown"])))
    feed = max(60.0, float(feed_mm_min or min(mat["max_feed"], rpm * flutes * mat["chipload_mm"])))
    plunge = max(40.0, min(feed * 0.5, float(plunge_mm_min)))
    r = td * 0.5

    lines = [
        f"(RoboCAD Studio v6.0 - 3-Axis CNC CAM)",
        f"(Part: {part_name} | {lx:.1f}x{ly:.1f}x{thick:.2f} mm)",
        f"(Material: {mat['label']} | Tool: D{td:.1f}mm {flutes}F)",
        "G21 (Units: mm)",
        "G90 (Absolute positioning)",
        "G17 (XY plane)",
        f"G00 Z{safe_z_mm:.2f}",
        f"M03 S{rpm}",
        "G04 P1.5 (Spindle spin-up)",
    ]

    total_dist_mm = 0.0
    hole_list = holes or []

    # 1) Peck-drill mounting holes first
    for idx, h in enumerate(hole_list):
        hx = float(h.get("x_mm", h.get("x", 0.0)))
        hy = float(h.get("y_mm", h.get("y", 0.0)))
        hd = float(h.get("diameter_mm", h.get("d", 3.2)))
        lines.append(f"(Hole {idx+1}: D{hd:.2f}mm at X{hx:.2f} Y{hy:.2f})")
        lines.append(f"G00 X{hx:.3f} Y{hy:.3f}")
        z_cur = 0.0
        while z_cur > -thick:
            z_cur = max(-thick - 0.3, z_cur - step)
            lines.append(f"G01 Z{z_cur:.3f} F{plunge:.0f}")
            lines.append(f"G00 Z2.000")
            total_dist_mm += abs(z_cur) + 2.0
        lines.append(f"G00 Z{safe_z_mm:.2f}")

    # 2) Exterior profile contour with tool radius offset (+r) and optional holding tabs
    x0, y0 = -lx * 0.5 - r, -ly * 0.5 - r
    x1, y1 = lx * 0.5 + r, ly * 0.5 + r
    z_cur = 0.0
    pass_idx = 0
    lines.append("(Exterior Profile Contour)")
    lines.append(f"G00 X{x0:.3f} Y{y0:.3f}")
    while z_cur > -thick - 0.15:
        pass_idx += 1
        z_cur = max(-thick - 0.2, z_cur - step)
        tab_z = min(-0.5, -thick + 0.8) if (include_tabs and z_cur <= -thick + 1.0) else z_cur
        lines.append(f"(Pass {pass_idx}: Z={z_cur:.3f} mm)")
        lines.append(f"G01 Z{z_cur:.3f} F{plunge:.0f}")
        lines.append(f"G01 X{0.0:.3f} Y{y0:.3f} F{feed:.0f}")
        if include_tabs and tab_z > z_cur:
            lines.append(f"G01 Z{tab_z:.3f} F{plunge:.0f}")
            lines.append(f"G01 X{4.0:.3f} Y{y0:.3f} F{feed:.0f}")
            lines.append(f"G01 Z{z_cur:.3f} F{plunge:.0f}")
        lines.append(f"G01 X{x1:.3f} Y{y0:.3f} F{feed:.0f}")
        lines.append(f"G01 X{x1:.3f} Y{y1:.3f} F{feed:.0f}")
        lines.append(f"G01 X{x0:.3f} Y{y1:.3f} F{feed:.0f}")
        lines.append(f"G01 X{x0:.3f} Y{y0:.3f} F{feed:.0f}")
        total_dist_mm += 2.0 * ((x1 - x0) + (y1 - y0)) + abs(z_cur)

    lines.extend([
        f"G00 Z{safe_z_mm:.2f}",
        "M05 (Spindle stop)",
        "G00 X0.000 Y0.000",
        "M30 (Program end)",
    ])

    cutting_speed_m_min = math.pi * td * rpm / 1000.0
    chip_load = feed / max(1.0, rpm * flutes)
    est_time_min = total_dist_mm / max(1.0, feed) + (len(hole_list) * 0.08)

    return {
        "filename": f"{part_name}_D{td:.0f}mm.nc",
        "gcode": "\n".join(lines) + "\n",
        "stats": {
            "material": mat["label"],
            "tool_dia_mm": td,
            "spindle_rpm": rpm,
            "feed_mm_min": round(feed, 1),
            "stepdown_mm": round(step, 2),
            "num_passes": pass_idx,
            "hole_count": len(hole_list),
            "cutting_speed_m_min": round(cutting_speed_m_min, 1),
            "chip_load_mm_tooth": round(chip_load, 4),
            "est_time_min": round(est_time_min, 2),
            "line_count": len(lines),
        },
    }
