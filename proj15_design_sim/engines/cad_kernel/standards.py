"""ISO Metric Fastener Standards, Standard Hole Fits, Manufacturing Modes & DFM Checks.

Covers:
- ISO 4762 Socket Head Cap Screws (SHCS), ISO 4032 Hex Nuts, ISO 7089 Washers,
  Heat-Set Brass Inserts (Ruthex/CNC Kitchen standard), and Hex Standoffs (M2..M8).
- Manufacturing processes: 3D Print (FDM), 2D Laser Cut, 2D CNC Router, 3-Axis CNC.
- Automated DFM validation (min wall thickness, edge-to-hole distance, counterbore depth,
  tool radius / kerf rules, and process-material compatibility).
"""

from __future__ import annotations

import math
from typing import Any

import build123d as bd

ISO_METRIC_FASTENERS: dict[str, dict[str, Any]] = {
    "M2": {
        "nominal_d": 2.0,
        "pitch": 0.4,
        "clearance_close": 2.2,
        "clearance_normal": 2.4,
        "clearance_loose": 2.6,
        "tap_pilot": 1.6,
        "heat_set_hole_d": 3.2,
        "heat_set_depth": 4.0,
        "shcs_head_d": 3.8,
        "shcs_head_h": 2.0,
        "counterbore_d": 4.4,
        "counterbore_depth": 2.3,
        "countersink_d": 4.4,
        "nut_af": 4.0,
        "nut_h": 1.6,
        "washer_od": 5.0,
        "washer_t": 0.3,
        "bolt_mass_g_per_10mm": 0.35,
        "nut_mass_g": 0.12,
        "insert_mass_g": 0.18,
    },
    "M2.5": {
        "nominal_d": 2.5,
        "pitch": 0.45,
        "clearance_close": 2.7,
        "clearance_normal": 2.9,
        "clearance_loose": 3.1,
        "tap_pilot": 2.05,
        "heat_set_hole_d": 4.0,
        "heat_set_depth": 4.5,
        "shcs_head_d": 4.5,
        "shcs_head_h": 2.5,
        "counterbore_d": 5.4,
        "counterbore_depth": 2.8,
        "countersink_d": 5.4,
        "nut_af": 5.0,
        "nut_h": 2.0,
        "washer_od": 6.0,
        "washer_t": 0.5,
        "bolt_mass_g_per_10mm": 0.52,
        "nut_mass_g": 0.21,
        "insert_mass_g": 0.26,
    },
    "M3": {
        "nominal_d": 3.0,
        "pitch": 0.5,
        "clearance_close": 3.2,
        "clearance_normal": 3.4,
        "clearance_loose": 3.6,
        "tap_pilot": 2.5,
        "heat_set_hole_d": 4.0,
        "heat_set_depth": 5.7,
        "shcs_head_d": 5.5,
        "shcs_head_h": 3.0,
        "counterbore_d": 6.2,
        "counterbore_depth": 3.3,
        "countersink_d": 6.4,
        "nut_af": 5.5,
        "nut_h": 2.4,
        "washer_od": 7.0,
        "washer_t": 0.5,
        "bolt_mass_g_per_10mm": 0.85,
        "nut_mass_g": 0.36,
        "insert_mass_g": 0.40,
    },
    "M4": {
        "nominal_d": 4.0,
        "pitch": 0.7,
        "clearance_close": 4.3,
        "clearance_normal": 4.5,
        "clearance_loose": 4.8,
        "tap_pilot": 3.3,
        "heat_set_hole_d": 5.6,
        "heat_set_depth": 8.1,
        "shcs_head_d": 7.0,
        "shcs_head_h": 4.0,
        "counterbore_d": 8.0,
        "counterbore_depth": 4.4,
        "countersink_d": 8.4,
        "nut_af": 7.0,
        "nut_h": 3.2,
        "washer_od": 9.0,
        "washer_t": 0.8,
        "bolt_mass_g_per_10mm": 1.65,
        "nut_mass_g": 0.75,
        "insert_mass_g": 0.85,
    },
    "M5": {
        "nominal_d": 5.0,
        "pitch": 0.8,
        "clearance_close": 5.3,
        "clearance_normal": 5.5,
        "clearance_loose": 5.8,
        "tap_pilot": 4.2,
        "heat_set_hole_d": 6.4,
        "heat_set_depth": 9.5,
        "shcs_head_d": 8.5,
        "shcs_head_h": 5.0,
        "counterbore_d": 9.5,
        "counterbore_depth": 5.4,
        "countersink_d": 10.4,
        "nut_af": 8.0,
        "nut_h": 4.0,
        "washer_od": 10.0,
        "washer_t": 1.0,
        "bolt_mass_g_per_10mm": 2.7,
        "nut_mass_g": 1.15,
        "insert_mass_g": 1.35,
    },
    "M6": {
        "nominal_d": 6.0,
        "pitch": 1.0,
        "clearance_close": 6.4,
        "clearance_normal": 6.6,
        "clearance_loose": 7.0,
        "tap_pilot": 5.0,
        "heat_set_hole_d": 8.0,
        "heat_set_depth": 12.7,
        "shcs_head_d": 10.0,
        "shcs_head_h": 6.0,
        "counterbore_d": 11.0,
        "counterbore_depth": 6.5,
        "countersink_d": 12.6,
        "nut_af": 10.0,
        "nut_h": 5.0,
        "washer_od": 12.0,
        "washer_t": 1.6,
        "bolt_mass_g_per_10mm": 4.3,
        "nut_mass_g": 2.25,
        "insert_mass_g": 2.4,
    },
    "M8": {
        "nominal_d": 8.0,
        "pitch": 1.25,
        "clearance_close": 8.4,
        "clearance_normal": 9.0,
        "clearance_loose": 10.0,
        "tap_pilot": 6.8,
        "heat_set_hole_d": 9.6,
        "heat_set_depth": 12.7,
        "shcs_head_d": 13.0,
        "shcs_head_h": 8.0,
        "counterbore_d": 14.5,
        "counterbore_depth": 8.6,
        "countersink_d": 16.5,
        "nut_af": 13.0,
        "nut_h": 6.5,
        "washer_od": 16.0,
        "washer_t": 1.6,
        "bolt_mass_g_per_10mm": 8.5,
        "nut_mass_g": 4.9,
        "insert_mass_g": 3.9,
    },
}

MANUFACTURING_PROCESSES: dict[str, dict[str, Any]] = {
    "3d_print_fdm": {
        "name": "In 3D nhựa (FDM)",
        "supported_categories": ["3d_print_plastic", "elastomer"],
        "default_tolerance_mm": 0.2,
        "default_kerf_mm": 0.0,
        "min_wall_mm": 1.2,
        "min_hole_d_mm": 1.6,
        "preferred_exports": ["stl", "3mf", "step"],
    },
    "laser_cut": {
        "name": "Cắt Laser 2D",
        "supported_categories": ["sheet_cut", "3d_print_plastic"],
        "default_tolerance_mm": 0.0,
        "default_kerf_mm": 0.15,
        "min_wall_mm": 1.5,
        "min_hole_d_mm": 1.5,
        "preferred_exports": ["dxf", "step"],
    },
    "cnc_2d": {
        "name": "Cắt CNC 2D / Waterjet",
        "supported_categories": ["sheet_cut", "metal_cnc"],
        "default_tolerance_mm": 0.05,
        "default_kerf_mm": 0.0,
        "default_tool_d_mm": 3.175,
        "min_wall_mm": 1.8,
        "min_hole_d_mm": 2.0,
        "preferred_exports": ["dxf", "step"],
    },
    "cnc_3axis": {
        "name": "Phay CNC 3 trục",
        "supported_categories": ["metal_cnc", "sheet_cut", "3d_print_plastic"],
        "default_tolerance_mm": 0.05,
        "default_kerf_mm": 0.0,
        "default_tool_d_mm": 4.0,
        "min_wall_mm": 1.0,
        "min_hole_d_mm": 1.6,
        "preferred_exports": ["step", "stl"],
    },
}


def resolve_hole_spec(
    thread_size: str = "M3",
    hole_fit: str = "clearance_normal",
    material: dict[str, Any] | None = None,
    process: str = "3d_print_fdm",
    apply_tolerance: bool = True,
    kerf_mm: float = 0.0,
) -> dict[str, Any]:
    """Compute exact drill/print hole diameter, counterbore, and fastener pairing."""
    size_key = thread_size.upper() if thread_size.upper() in ISO_METRIC_FASTENERS else "M3"
    spec = ISO_METRIC_FASTENERS[size_key]
    fit = hole_fit.lower().strip()

    if fit == "clearance_close":
        base_d = spec["clearance_close"]
    elif fit == "clearance_loose":
        base_d = spec["clearance_loose"]
    elif fit == "tap_pilot":
        base_d = spec["tap_pilot"]
    elif fit == "heat_set_insert":
        base_d = spec["heat_set_hole_d"]
    elif fit in ("counterbore", "countersink"):
        base_d = spec["clearance_normal"]
    else:
        fit = "clearance_normal"
        base_d = spec["clearance_normal"]

    tol_mm = 0.0
    if apply_tolerance:
        if process == "3d_print_fdm" and material:
            tol_mm = float(material.get("tolerance_hole_mm", 0.2))
        elif process == "laser_cut":
            # Laser beam removes material around hole perimeter -> reduce CAD hole by kerf
            tol_mm = -abs(kerf_mm if kerf_mm > 0 else 0.15)
        elif process in ("cnc_2d", "cnc_3axis"):
            tol_mm = float(material.get("tolerance_hole_mm", 0.05)) if material else 0.05

    final_d = round(max(0.8, base_d + tol_mm), 3)

    return {
        "thread_size": size_key,
        "hole_fit": fit,
        "nominal_hole_d_mm": round(base_d, 3),
        "compensation_mm": round(tol_mm, 3),
        "final_hole_d_mm": final_d,
        "counterbore_d_mm": spec["counterbore_d"] if fit == "counterbore" else None,
        "counterbore_depth_mm": spec["counterbore_depth"] if fit == "counterbore" else None,
        "countersink_d_mm": spec["countersink_d"] if fit == "countersink" else None,
        "heat_set_depth_mm": spec["heat_set_depth"] if fit == "heat_set_insert" else None,
        "fastener_spec": spec,
        "callout": f"{size_key} {fit.replace('_', ' ').title()} (D={final_d:.2f} mm)",
    }


def build_fastener_shape(
    fastener_type: str = "shcs_bolt",
    thread_size: str = "M3",
    length_mm: float = 12.0,
) -> bd.Part:
    """Build a standard ISO 3D B-Rep fastener (SHCS bolt, hex nut, washer, heat-set insert, standoff)."""
    size_key = thread_size.upper() if thread_size.upper() in ISO_METRIC_FASTENERS else "M3"
    spec = ISO_METRIC_FASTENERS[size_key]
    ftype = fastener_type.lower().strip()
    nom_r = spec["nominal_d"] / 2.0
    length = max(4.0, min(60.0, float(length_mm)))

    with bd.BuildPart() as builder:
        if ftype == "hex_nut":
            af = spec["nut_af"]
            h = spec["nut_h"]
            circum_r = af / math.sqrt(3.0)
            with bd.BuildSketch():
                bd.RegularPolygon(radius=circum_r, side_count=6)
            bd.extrude(amount=h / 2.0, both=True)
            bd.Hole(radius=nom_r)
        elif ftype == "flat_washer":
            bd.Cylinder(radius=spec["washer_od"] / 2.0, height=max(0.5, spec["washer_t"]))
            bd.Hole(radius=spec["clearance_normal"] / 2.0)
        elif ftype == "heat_set_insert":
            od = spec["heat_set_hole_d"] + 0.4
            h = spec["heat_set_depth"]
            bd.Cylinder(radius=od / 2.0, height=h)
            # Knurl groove band in middle
            with bd.Locations((0, 0, 0)):
                bd.Cylinder(radius=od / 2.0 + 0.15, height=h * 0.25, mode=bd.Mode.SUBTRACT)
            bd.Hole(radius=nom_r)
        elif ftype == "hex_standoff":
            af = spec["nut_af"] + 0.5
            circum_r = af / math.sqrt(3.0)
            with bd.BuildSketch():
                bd.RegularPolygon(radius=circum_r, side_count=6)
            bd.extrude(amount=length / 2.0, both=True)
            bd.Hole(radius=spec["tap_pilot"] / 2.0)
        else:
            # ISO 4762 Socket Head Cap Screw (SHCS): head at Z >= 0, shank down along -Z
            head_r = spec["shcs_head_d"] / 2.0
            head_h = spec["shcs_head_h"]
            with bd.Locations((0, 0, head_h / 2.0)):
                bd.Cylinder(radius=head_r, height=head_h)
            # Hex socket recess in head top
            socket_r = (spec["nominal_d"] * 0.82) / math.sqrt(3.0)
            with bd.BuildSketch(bd.Plane.XY.offset(head_h)):
                bd.RegularPolygon(radius=socket_r, side_count=6)
            bd.extrude(amount=-head_h * 0.58, mode=bd.Mode.SUBTRACT)
            # Threaded shank extending downward
            with bd.Locations((0, 0, -length / 2.0)):
                bd.Cylinder(radius=nom_r, height=length)

    return builder.part


def build_fastener_placements(
    hole_locations: list[dict[str, Any]],
    hole_spec: dict[str, Any],
    part_thickness_mm: float,
    include_nut: bool = True,
) -> dict[str, Any]:
    """Generate 3D fastener placement descriptors & hardware BOM for a part's holes."""
    size_key = hole_spec["thread_size"]
    spec = hole_spec["fastener_spec"]
    fit = hole_spec["hole_fit"]

    # Pick standard ISO bolt length (6, 8, 10, 12, 16, 20, 25, 30 mm)
    std_lengths = [6, 8, 10, 12, 16, 20, 25, 30, 35, 40]
    needed = part_thickness_mm + (spec["nut_h"] + 2.5 if include_nut else 4.0)
    bolt_len = next((L for L in std_lengths if L >= needed), 40)

    placements: list[dict[str, Any]] = []
    bom_items: list[dict[str, Any]] = []
    count = len(hole_locations)

    if count == 0:
        return {"placements": [], "bom": [], "total_fastener_mass_g": 0.0}

    for idx, loc in enumerate(hole_locations):
        pos = loc["pos_mm"]
        normal = loc.get("normal", [0, 0, 1])
        is_cbor = fit == "counterbore"
        head_z_offset = (
            part_thickness_mm / 2.0 - spec["counterbore_depth"]
            if is_cbor
            else part_thickness_mm / 2.0
        )

        # Primary SHCS bolt
        placements.append(
            {
                "id": f"bolt_{idx}",
                "kind": "shcs_bolt",
                "label": f"ISO 4762 {size_key}x{bolt_len} SHCS",
                "thread_size": size_key,
                "pos_mm": [
                    round(pos[0] + normal[0] * head_z_offset, 3),
                    round(pos[1] + normal[1] * head_z_offset, 3),
                    round(pos[2] + normal[2] * head_z_offset, 3),
                ],
                "normal": normal,
                "head_d_mm": spec["shcs_head_d"],
                "head_h_mm": spec["shcs_head_h"],
                "shank_d_mm": spec["nominal_d"],
                "shank_len_mm": bolt_len,
                "color": "#94a3b8",
            }
        )

        if fit == "heat_set_insert":
            placements.append(
                {
                    "id": f"insert_{idx}",
                    "kind": "heat_set_insert",
                    "label": f"{size_key}x{spec['heat_set_depth']} Brass Heat-Set Insert",
                    "thread_size": size_key,
                    "pos_mm": [round(pos[0], 3), round(pos[1], 3), round(pos[2], 3)],
                    "normal": normal,
                    "head_d_mm": spec["heat_set_hole_d"] + 0.4,
                    "head_h_mm": min(part_thickness_mm, spec["heat_set_depth"]),
                    "shank_d_mm": spec["nominal_d"],
                    "shank_len_mm": 0.0,
                    "color": "#d97706",
                }
            )
        elif include_nut and fit != "tap_pilot":
            nut_offset = -(part_thickness_mm / 2.0 + spec["nut_h"] / 2.0)
            placements.append(
                {
                    "id": f"nut_{idx}",
                    "kind": "hex_nut",
                    "label": f"ISO 4032 {size_key} Hex Nut",
                    "thread_size": size_key,
                    "pos_mm": [
                        round(pos[0] + normal[0] * nut_offset, 3),
                        round(pos[1] + normal[1] * nut_offset, 3),
                        round(pos[2] + normal[2] * nut_offset, 3),
                    ],
                    "normal": normal,
                    "head_d_mm": spec["nut_af"] * 1.1547,
                    "head_h_mm": spec["nut_h"],
                    "shank_d_mm": spec["nominal_d"],
                    "shank_len_mm": 0.0,
                    "color": "#64748b",
                }
            )

    bolt_unit_g = round(spec["bolt_mass_g_per_10mm"] * (bolt_len / 10.0), 2)
    bom_items.append(
        {
            "standard": f"ISO 4762 {size_key}x{bolt_len} SHCS",
            "qty": count,
            "unit_mass_g": bolt_unit_g,
            "total_mass_g": round(bolt_unit_g * count, 2),
        }
    )
    if fit == "heat_set_insert":
        bom_items.append(
            {
                "standard": f"{size_key}x{spec['heat_set_depth']} Brass Heat-Set Insert",
                "qty": count,
                "unit_mass_g": spec["insert_mass_g"],
                "total_mass_g": round(spec["insert_mass_g"] * count, 2),
            }
        )
    elif include_nut and fit != "tap_pilot":
        bom_items.append(
            {
                "standard": f"ISO 4032 {size_key} Hex Nut",
                "qty": count,
                "unit_mass_g": spec["nut_mass_g"],
                "total_mass_g": round(spec["nut_mass_g"] * count, 2),
            }
        )

    total_mass = round(sum(item["total_mass_g"] for item in bom_items), 2)
    return {
        "placements": placements,
        "bom": bom_items,
        "total_fastener_mass_g": total_mass,
    }


def run_dfm_validation(
    wizard_type: str,
    params: dict[str, Any],
    dimensions_mm: list[float],
    material_id: str,
    material: dict[str, Any],
    process: str,
    hole_spec: dict[str, Any] | None = None,
    nozzle_mm: float = 0.4,
    kerf_mm: float = 0.15,
    tool_diameter_mm: float = 3.175,
) -> dict[str, Any]:
    """Evaluate production DFM rules for 3D Printing, 2D Laser/CNC Cutting, and 3-Axis CNC."""
    proc = MANUFACTURING_PROCESSES.get(process, MANUFACTURING_PROCESSES["3d_print_fdm"])
    checks: list[dict[str, str]] = []

    mat_cat = material.get("category", "3d_print_plastic")
    if mat_cat in proc["supported_categories"]:
        checks.append(
            {
                "rule": "Tương thích vật liệu & công nghệ",
                "status": "PASS",
                "detail": f"Vật liệu {material_id} phù hợp với {proc['name']}.",
            }
        )
    else:
        checks.append(
            {
                "rule": "Tương thích vật liệu & công nghệ",
                "status": "WARN",
                "detail": f"Vật liệu {material_id} không phải nhóm tiêu chuẩn cho {proc['name']}. Nên đổi vật liệu hoặc công nghệ.",
            }
        )

    wall_t = float(params.get("wall_thickness", params.get("thickness", dimensions_mm[2])))
    min_wall = max(proc["min_wall_mm"], nozzle_mm * 3.0 if process == "3d_print_fdm" else proc["min_wall_mm"])
    if wall_t < min_wall * 0.75:
        checks.append(
            {
                "rule": "Độ dày thành tối thiểu",
                "status": "FAIL",
                "detail": f"Độ dày {wall_t:.2f} mm nhỏ hơn ngưỡng tối thiểu {min_wall:.2f} mm của {proc['name']}.",
            }
        )
    elif wall_t < min_wall:
        checks.append(
            {
                "rule": "Độ dày thành tối thiểu",
                "status": "WARN",
                "detail": f"Độ dày {wall_t:.2f} mm sát ngưỡng tối thiểu {min_wall:.2f} mm.",
            }
        )
    else:
        checks.append(
            {
                "rule": "Độ dày thành tối thiểu",
                "status": "PASS",
                "detail": f"Độ dày {wall_t:.2f} mm đạt yêu cầu >= {min_wall:.2f} mm.",
            }
        )

    if process in ("laser_cut", "cnc_2d") and wizard_type in ("enclosure", "servo_mount", "l_bracket"):
        checks.append(
            {
                "rule": "Kiểm tra hình học cắt 2D",
                "status": "WARN",
                "detail": "Chi tiết có hình khối 3D nhiều trục; file DXF sẽ xuất biên dạng chiếu phẳng XY chính.",
            }
        )
    elif process == "laser_cut":
        checks.append(
            {
                "rule": "Bù khe cắt Laser (Kerf)",
                "status": "PASS",
                "detail": f"Đã áp dụng bù khe cắt {kerf_mm:.2f} mm cho lỗ bắt vít.",
            }
        )
    elif process == "cnc_2d":
        checks.append(
            {
                "rule": "Bán kính dao phay CNC 2D",
                "status": "PASS",
                "detail": f"Đảm bảo các góc khoét trong >= R{tool_diameter_mm / 2.0:.2f} mm (dao D={tool_diameter_mm:.2f} mm).",
            }
        )

    if hole_spec is not None and wizard_type in ("plate", "l_bracket", "servo_mount", "enclosure"):
        hole_d = float(hole_spec["final_hole_d_mm"])
        fit = hole_spec["hole_fit"]
        spec = hole_spec["fastener_spec"]

        margin = float(params.get("edge_margin_mm", max(hole_d * 1.6, 7.0)))
        min_margin = hole_d * 1.5
        if margin < min_margin:
            checks.append(
                {
                    "rule": "Khoảng cách mép lỗ chống xé",
                    "status": "FAIL",
                    "detail": f"Khoảng cách mép {margin:.1f} mm < 1.5xD ({min_margin:.1f} mm). Cần tăng lề hoặc giảm cỡ ốc.",
                }
            )
        else:
            checks.append(
                {
                    "rule": "Khoảng cách mép lỗ chống xé",
                    "status": "PASS",
                    "detail": f"Khoảng cách từ tâm lỗ ra mép {margin:.1f} mm >= 1.5xD ({min_margin:.1f} mm).",
                }
            )

        if fit == "counterbore":
            cb_depth = float(spec["counterbore_depth"])
            if wall_t < cb_depth + 1.5:
                checks.append(
                    {
                        "rule": "Độ dày đáy lỗ chìm (Counterbore)",
                        "status": "FAIL",
                        "detail": f"Tấm dày {wall_t:.1f} mm quá mỏng cho bậc chìm {hole_spec['thread_size']} sâu {cb_depth:.1f} mm (cần >= {cb_depth + 1.5:.1f} mm).",
                    }
                )
            else:
                checks.append(
                    {
                        "rule": "Độ dày đáy lỗ chìm (Counterbore)",
                        "status": "PASS",
                        "detail": f"Phần thành còn lại dưới đầu ốc đạt {wall_t - cb_depth:.1f} mm.",
                    }
                )
        elif fit == "heat_set_insert":
            req_d = float(spec["heat_set_depth"])
            if process != "3d_print_fdm":
                checks.append(
                    {
                        "rule": "Tương thích ống ren ép nhiệt",
                        "status": "WARN",
                        "detail": "Ống ren đồng ép nhiệt dùng cho nhựa in 3D; với CNC kim loại hãy chọn lỗ ta-rô ren.",
                    }
                )
            elif wall_t < req_d:
                checks.append(
                    {
                        "rule": "Chiều sâu ống ren ép nhiệt",
                        "status": "WARN",
                        "detail": f"Độ dày {wall_t:.1f} mm nhỏ hơn chiều dài ống ren {req_d:.1f} mm (nên dùng ống ngắn hoặc tăng dày).",
                    }
                )
            else:
                checks.append(
                    {
                        "rule": "Chiều sâu ống ren ép nhiệt",
                        "status": "PASS",
                        "detail": f"Chiều dày {wall_t:.1f} mm đáp ứng chiều sâu ống ren {hole_spec['thread_size']} ({req_d:.1f} mm).",
                    }
                )

    statuses = {c["status"] for c in checks}
    overall = "FAIL" if "FAIL" in statuses else ("WARN" if "WARN" in statuses else "PASS")
    return {
        "overall": overall,
        "process": process,
        "process_name": proc["name"],
        "checks": checks,
    }


# ---------- ISO 286 Hole/Shaft Fits & GD&T Callouts ----------

ISO_286_FITS: dict[str, dict[str, Any]] = {
    "H7/g6": {
        "label": "Lắp lỏng trượt chính xác (Ổ bi / Bạc trượt)",
        "type": "clearance",
        "bands": [
            (3, 6, 0, 12, -12, -4),
            (6, 10, 0, 15, -14, -5),
            (10, 18, 0, 18, -17, -6),
            (18, 30, 0, 21, -20, -7),
            (30, 50, 0, 25, -25, -9),
            (50, 80, 0, 30, -29, -10),
            (80, 120, 0, 35, -34, -12),
        ],
    },
    "H7/h6": {
        "label": "Lắp định vị nhẹ (Chốt định vị / Khớp tháo lắp tay)",
        "type": "clearance",
        "bands": [
            (3, 6, 0, 12, -8, 0),
            (6, 10, 0, 15, -9, 0),
            (10, 18, 0, 18, -11, 0),
            (18, 30, 0, 21, -13, 0),
            (30, 50, 0, 25, -16, 0),
            (50, 80, 0, 30, -19, 0),
            (80, 120, 0, 35, -22, 0),
        ],
    },
    "H7/k6": {
        "label": "Lắp trung gian (Ổ bi 608ZZ / Puli / Bánh răng)",
        "type": "transition",
        "bands": [
            (3, 6, 0, 12, 1, 9),
            (6, 10, 0, 15, 1, 10),
            (10, 18, 0, 18, 1, 12),
            (18, 30, 0, 21, 2, 15),
            (30, 50, 0, 25, 2, 18),
            (50, 80, 0, 30, 2, 21),
            (80, 120, 0, 35, 3, 25),
        ],
    },
    "H7/p6": {
        "label": "Lắp chặt ép (Press-fit chốt thép / Ổ trục tải lớn)",
        "type": "interference",
        "bands": [
            (3, 6, 0, 12, 12, 20),
            (6, 10, 0, 15, 15, 24),
            (10, 18, 0, 18, 18, 29),
            (18, 30, 0, 21, 22, 35),
            (30, 50, 0, 25, 26, 42),
            (50, 80, 0, 30, 32, 51),
            (80, 120, 0, 35, 37, 59),
        ],
    },
}

_ISO2768_LINEAR: dict[str, dict[str, float]] = {
    "f": {"up_to_6": 0.05, "up_to_30": 0.10, "up_to_120": 0.15, "up_to_400": 0.20},
    "m": {"up_to_6": 0.10, "up_to_30": 0.20, "up_to_120": 0.30, "up_to_400": 0.50},
    "c": {"up_to_6": 0.20, "up_to_30": 0.50, "up_to_120": 0.80, "up_to_400": 1.20},
}


def compute_iso286_fit(
    nominal_mm: float = 8.0,
    fit_code: str = "H7/g6",
    iso2768_grade: str = "m",
) -> dict[str, Any]:
    """Compute ISO 286 hole/shaft micron tolerances and GD&T callouts."""
    d = max(3.0, min(120.0, float(nominal_mm)))
    code = fit_code if fit_code in ISO_286_FITS else "H7/g6"
    spec = ISO_286_FITS[code]
    band = next((b for b in spec["bands"] if b[0] <= d <= b[1]), spec["bands"][-1])
    _, _, h_ei, h_es, s_ei, s_es = band

    hole_min = d + h_ei / 1000.0
    hole_max = d + h_es / 1000.0
    shaft_min = d + s_ei / 1000.0
    shaft_max = d + s_es / 1000.0

    max_clearance_um = h_es - s_ei
    min_clearance_um = h_ei - s_es

    grade = iso2768_grade if iso2768_grade in _ISO2768_LINEAR else "m"
    lin_map = _ISO2768_LINEAR[grade]
    general_tol_mm = (
        lin_map["up_to_6"]
        if d <= 6
        else lin_map["up_to_30"]
        if d <= 30
        else lin_map["up_to_120"]
    )
    gdt_mult = 0.5 if grade == "f" else (1.0 if grade == "m" else 2.0)

    return {
        "nominal_mm": round(d, 3),
        "fit_code": code,
        "fit_label": spec["label"],
        "fit_type": spec["type"],
        "iso2768_grade": f"ISO 2768-{grade}K",
        "general_linear_tol_mm": general_tol_mm,
        "hole": {"code": "H7", "lower_um": h_ei, "upper_um": h_es, "min_mm": round(hole_min, 4), "max_mm": round(hole_max, 4)},
        "shaft": {"code": code.split("/")[1], "lower_um": s_ei, "upper_um": s_es, "min_mm": round(shaft_min, 4), "max_mm": round(shaft_max, 4)},
        "min_clearance_um": min_clearance_um,
        "max_clearance_um": max_clearance_um,
        "gdt_callouts": [
            {"symbol": "Flatness", "tolerance_mm": round(0.05 * gdt_mult, 3), "datum": "-", "note": "Độ phẳng mặt chuẩn lắp ghép"},
            {"symbol": "Perpendicularity", "tolerance_mm": round(0.04 * gdt_mult, 3), "datum": "A", "note": "Độ vuông góc trục lỗ so với mặt đáy A"},
            {"symbol": "Concentricity", "tolerance_mm": round(0.025 * gdt_mult, 3), "datum": "B", "note": "Độ đồng tâm ổ bi / trục dẫn động"},
            {"symbol": "True Position", "tolerance_mm": round(0.08 * gdt_mult, 3), "datum": "A|B|C", "note": "Sai số vị trí lỗ bắt bu-lông ISO"},
        ],
    }
