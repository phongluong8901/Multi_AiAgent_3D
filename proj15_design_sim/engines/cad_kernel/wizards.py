"""Parametric Wizards for 3D Printing, 2D Laser/CNC Cutting, and ISO Fasteners.

Supports 7 generators:
- plate: Mounting plate (4-corner / 6-grid / 6-bolt-circle, counterbore, weight-reduction cutout)
- l_bracket: Sheet-metal / 3D-printed 90-degree L-bracket with gussets and ISO holes
- spur_gear: Parametric spur gear with teeth and bore
- extrusion: Aluminum T-slot profile (2020 / 3030)
- servo_mount: Flanged U-bracket servo mount (STS3215 / MG996R)
- enclosure: Snap-fit PCB enclosure with internal standoffs & USB cutout
- fastener_preview: Standalone ISO metric SHCS bolt, hex nut, washer, heat-set insert, or standoff
"""

from __future__ import annotations

import math
from typing import Any

import build123d as bd

from .parametric_cad import build_sample_plate
from .standards import build_fastener_shape


def build_l_bracket(
    base_length: float = 65.0,
    upright_height: float = 50.0,
    width: float = 35.0,
    thickness: float = 4.0,
    hole_diameter: float = 3.4,
    gusset: bool = True,
) -> tuple[bd.Part, list[dict[str, Any]]]:
    """Build a 90-degree robotics L-bracket with optional reinforcing gussets and ISO holes."""
    t = max(2.0, min(12.0, thickness))
    bl = max(25.0, base_length)
    uh = max(25.0, upright_height)
    w = max(18.0, width)
    hr = max(0.8, hole_diameter / 2.0)

    base_hx = bl * 0.22
    base_hy = w * 0.27
    up_hz = uh * 0.52

    with bd.BuildPart() as builder:
        # Horizontal base flange centered at X=0, Z=0
        bd.Box(bl, w, t)
        # Vertical upright flange at -X edge extending upward (+Z)
        with bd.Locations((-bl / 2.0 + t / 2.0, 0.0, uh / 2.0 - t / 2.0)):
            bd.Box(t, w, uh)

        # Two triangular side gusset ribs
        if gusset and w >= 20.0:
            rib_l = min(bl * 0.45, uh * 0.45)
            rib_t = min(3.5, t * 0.85)
            for sign in (-1.0, 1.0):
                y_pos = sign * (w / 2.0 - rib_t / 2.0)
                with bd.BuildSketch(bd.Plane.XZ.offset(-y_pos)):
                    with bd.BuildLine():
                        x0 = -bl / 2.0 + t
                        z0 = t / 2.0
                        bd.Polyline(
                            (x0, z0),
                            (x0 + rib_l, z0),
                            (x0, z0 + rib_l),
                            close=True,
                        )
                    bd.make_face()
                bd.extrude(amount=rib_t / 2.0, both=True)

        # 2 base mounting holes through Z
        with bd.Locations((base_hx, base_hy, 0.0), (base_hx, -base_hy, 0.0)):
            bd.Hole(radius=hr)

        # 2 upright flange mounting holes along X
        with bd.Locations(
            (-bl / 2.0 + t / 2.0, base_hy, up_hz),
            (-bl / 2.0 + t / 2.0, -base_hy, up_hz),
        ):
            bd.Cylinder(radius=hr, height=t * 3.0, rotation=(0, 90, 0), mode=bd.Mode.SUBTRACT)

    hole_meta = [
        {"pos_mm": [round(base_hx, 3), round(base_hy, 3), 0.0], "normal": [0, 0, 1], "diameter_mm": round(hole_diameter, 3)},
        {"pos_mm": [round(base_hx, 3), round(-base_hy, 3), 0.0], "normal": [0, 0, 1], "diameter_mm": round(hole_diameter, 3)},
    ]
    return builder.part, hole_meta


def build_spur_gear(
    module: float = 2.0,
    teeth: int = 20,
    thickness: float = 8.0,
    bore_diameter: float = 5.0,
    hole_tolerance_mm: float = 0.0,
) -> tuple[bd.Part, list[dict[str, Any]]]:
    """Generate a parametric spur gear with involute-approximated teeth and center bore."""
    teeth = max(8, min(60, int(teeth)))
    pitch_r = (module * teeth) / 2.0
    addendum = module
    dedendum = 1.15 * module
    outer_r = pitch_r + addendum
    root_r = max(bore_diameter / 2.0 + 2.0, pitch_r - dedendum)
    bore_r = max(1.0, (bore_diameter + hole_tolerance_mm) / 2.0)

    pts: list[tuple[float, float]] = []
    step_angle = 2.0 * math.pi / teeth
    for i in range(teeth):
        base = i * step_angle
        a0 = base
        a1 = base + step_angle * 0.22
        a2 = base + step_angle * 0.42
        a3 = base + step_angle * 0.64
        pts.append((root_r * math.cos(a0), root_r * math.sin(a0)))
        pts.append((outer_r * math.cos(a1), outer_r * math.sin(a1)))
        pts.append((outer_r * math.cos(a2), outer_r * math.sin(a2)))
        pts.append((root_r * math.cos(a3), root_r * math.sin(a3)))

    with bd.BuildPart() as builder:
        with bd.BuildSketch():
            with bd.BuildLine():
                bd.Polyline(*pts, close=True)
            bd.make_face()
        bd.extrude(amount=thickness / 2.0, both=True)
        bd.Hole(radius=bore_r)

    return builder.part, []


def build_aluminum_extrusion(
    profile_size: int = 20,
    length: float = 150.0,
    hole_tolerance_mm: float = 0.0,
) -> tuple[bd.Part, list[dict[str, Any]]]:
    """Generate a 2020 or 3030 T-slot aluminum extrusion rail along the Z axis."""
    size = 30.0 if profile_size >= 25 else 20.0
    slot_w = 6.2 if size == 20.0 else 8.2
    slot_d = 5.5 if size == 20.0 else 8.0
    inner_w = 10.5 if size == 20.0 else 15.0
    inner_d = 3.0 if size == 20.0 else 4.5
    center_hole_r = (5.0 if size == 20.0 else 6.8) / 2.0 + hole_tolerance_mm / 2.0

    with bd.BuildPart() as builder:
        bd.Box(size, size, length)
        bd.fillet(builder.edges().filter_by(bd.Axis.Z), radius=1.2)
        bd.Hole(radius=center_hole_r)

        for angle in (0, 90, 180, 270):
            rad = math.radians(angle)
            cx = math.cos(rad)
            cy = math.sin(rad)
            neck_dist = size / 2.0 - slot_d / 2.0
            pocket_dist = size / 2.0 - slot_d + inner_d / 2.0
            if angle in (0, 180):
                with bd.Locations((cx * neck_dist, 0, 0)):
                    bd.Box(slot_d + 0.5, slot_w, length + 2.0, mode=bd.Mode.SUBTRACT)
                with bd.Locations((cx * pocket_dist, 0, 0)):
                    bd.Box(inner_d, inner_w, length + 2.0, mode=bd.Mode.SUBTRACT)
            else:
                with bd.Locations((0, cy * neck_dist, 0)):
                    bd.Box(slot_w, slot_d + 0.5, length + 2.0, mode=bd.Mode.SUBTRACT)
                with bd.Locations((0, cy * pocket_dist, 0)):
                    bd.Box(inner_w, inner_d, length + 2.0, mode=bd.Mode.SUBTRACT)

    return builder.part, []


def build_servo_mount(
    servo_model: str = "STS3215",
    wall_thickness: float = 3.5,
    hole_diameter: float = 3.4,
) -> tuple[bd.Part, list[dict[str, Any]]]:
    """Generate a flanged U-bracket servo mount sized for STS3215 or MG996R."""
    if servo_model.upper() == "MG996R":
        body_l, body_w, body_h = 40.7, 20.4, 38.0
        mount_dx, mount_dy = 24.5, 5.0
    else:
        body_l, body_w, body_h = 45.6, 25.1, 35.4
        mount_dx, mount_dy = 26.5, 9.5

    outer_l = body_l + 2.0 * wall_thickness + 16.0
    outer_w = body_w + 2.0 * wall_thickness
    base_h = wall_thickness
    collar_h = min(18.0, body_h * 0.55)
    hr = max(0.8, hole_diameter / 2.0)

    coords = [
        (mount_dx, mount_dy),
        (-mount_dx, mount_dy),
        (mount_dx, -mount_dy),
        (-mount_dx, -mount_dy),
    ]
    base_z = -(collar_h - base_h) / 2.0

    with bd.BuildPart() as builder:
        bd.Box(body_l + 2.0 * wall_thickness, outer_w, collar_h)
        with bd.Locations((0, 0, base_z)):
            bd.Box(outer_l, outer_w, base_h)
        with bd.Locations((0, 0, base_h / 2.0)):
            bd.Box(body_l, body_w, collar_h + 2.0, mode=bd.Mode.SUBTRACT)
        with bd.Locations(*[(x, y, 0.0) for x, y in coords]):
            bd.Hole(radius=hr)

    hole_meta = [
        {"pos_mm": [round(x, 3), round(y, 3), round(base_z, 3)], "normal": [0, 0, 1], "diameter_mm": round(hole_diameter, 3)}
        for x, y in coords
    ]
    return builder.part, hole_meta


def build_snap_enclosure(
    length: float = 75.0,
    width: float = 48.0,
    height: float = 24.0,
    wall_thickness: float = 2.4,
    standoff_height: float = 5.0,
    pcb_hole_dx: float = 46.5,
    pcb_hole_dy: float = 23.0,
    hole_diameter: float = 2.7,
) -> tuple[bd.Part, list[dict[str, Any]]]:
    """Generate a parametric snap-fit PCB enclosure with internal standoffs and USB cutout."""
    inner_l = max(20.0, length - 2.0 * wall_thickness)
    inner_w = max(16.0, width - 2.0 * wall_thickness)
    floor_t = wall_thickness
    sx = min(pcb_hole_dx / 2.0, inner_l / 2.0 - 4.0)
    sy = min(pcb_hole_dy / 2.0, inner_w / 2.0 - 4.0)
    screw_r = max(0.8, hole_diameter / 2.0)
    standoff_z = -height / 2.0 + floor_t + standoff_height / 2.0

    coords = [(sx, sy), (-sx, sy), (sx, -sy), (-sx, -sy)]

    with bd.BuildPart() as builder:
        bd.Box(length, width, height)
        bd.fillet(builder.edges().filter_by(bd.Axis.Z), radius=min(3.5, wall_thickness * 1.4))

        cavity_h = height - floor_t
        with bd.Locations((0, 0, floor_t / 2.0 + 0.5)):
            bd.Box(inner_l, inner_w, cavity_h + 1.0, mode=bd.Mode.SUBTRACT)

        for px, py in coords:
            with bd.Locations((px, py, standoff_z)):
                bd.Cylinder(radius=max(3.0, screw_r + 1.6), height=standoff_height)
                bd.Cylinder(
                    radius=screw_r,
                    height=standoff_height + 0.5,
                    mode=bd.Mode.SUBTRACT,
                )

        usb_z = -height / 2.0 + floor_t + standoff_height + 3.5
        with bd.Locations((-length / 2.0, 0, usb_z)):
            bd.Box(wall_thickness * 3.0, 12.0, 7.0, mode=bd.Mode.SUBTRACT)

        rim_z = height / 2.0 - 2.5
        for sign in (-1.0, 1.0):
            with bd.Locations((0, sign * (inner_w / 2.0 - 0.6), rim_z)):
                bd.Box(min(18.0, inner_l * 0.3), 1.2, 2.0)

    hole_meta = [
        {"pos_mm": [round(px, 3), round(py, 3), round(standoff_z, 3)], "normal": [0, 0, 1], "diameter_mm": round(hole_diameter, 3)}
        for px, py in coords
    ]
    return builder.part, hole_meta


def build_wizard_part_with_meta(
    wizard_type: str,
    params: dict[str, Any],
    hole_spec: dict[str, Any] | None = None,
    hole_tolerance_mm: float = 0.0,
) -> tuple[bd.Part, list[dict[str, Any]], float]:
    """Build B-Rep part and return (part, hole_locations, effective_fastener_grip_thickness)."""
    wt = wizard_type.lower().strip()
    eff_hole_d = float(
        hole_spec["final_hole_d_mm"]
        if hole_spec is not None
        else float(params.get("hole_diameter", 3.2)) + hole_tolerance_mm
    )

    if wt == "plate":
        t = float(params.get("thickness", 4.0))
        part, holes = build_sample_plate(
            length=float(params.get("length", 100.0)),
            width=float(params.get("width", 60.0)),
            thickness=t,
            hole_diameter=eff_hole_d,
            fillet_radius=float(params.get("fillet_radius", 4.0)),
            hole_tolerance_mm=0.0,
            edge_margin_mm=params.get("edge_margin_mm"),
            counterbore_d_mm=hole_spec.get("counterbore_d_mm") if hole_spec else None,
            counterbore_depth_mm=hole_spec.get("counterbore_depth_mm") if hole_spec else None,
            weight_reduction=bool(params.get("weight_reduction", False)),
            hole_pattern=str(params.get("hole_pattern", "corners_4")),
        )
        return part, holes, t

    if wt == "l_bracket":
        t = float(params.get("thickness", 4.0))
        part, holes = build_l_bracket(
            base_length=float(params.get("base_length", 65.0)),
            upright_height=float(params.get("upright_height", 50.0)),
            width=float(params.get("width", 35.0)),
            thickness=t,
            hole_diameter=eff_hole_d,
            gusset=bool(params.get("gusset", True)),
        )
        return part, holes, t

    if wt == "spur_gear":
        t = float(params.get("thickness", 8.0))
        part, holes = build_spur_gear(
            module=float(params.get("module", 2.0)),
            teeth=int(params.get("teeth", 20)),
            thickness=t,
            bore_diameter=float(params.get("bore_diameter", 5.0)),
            hole_tolerance_mm=hole_tolerance_mm,
        )
        return part, holes, t

    if wt == "extrusion":
        part, holes = build_aluminum_extrusion(
            profile_size=int(params.get("profile_size", 20)),
            length=float(params.get("length", 150.0)),
            hole_tolerance_mm=hole_tolerance_mm,
        )
        return part, holes, float(params.get("profile_size", 20))

    if wt == "servo_mount":
        wt_mm = float(params.get("wall_thickness", 3.5))
        part, holes = build_servo_mount(
            servo_model=str(params.get("servo_model", "STS3215")),
            wall_thickness=wt_mm,
            hole_diameter=eff_hole_d,
        )
        return part, holes, wt_mm

    if wt == "enclosure":
        sh = float(params.get("standoff_height", 5.0))
        part, holes = build_snap_enclosure(
            length=float(params.get("length", 75.0)),
            width=float(params.get("width", 48.0)),
            height=float(params.get("height", 24.0)),
            wall_thickness=float(params.get("wall_thickness", 2.4)),
            standoff_height=sh,
            pcb_hole_dx=float(params.get("pcb_hole_dx", 46.5)),
            pcb_hole_dy=float(params.get("pcb_hole_dy", 23.0)),
            hole_diameter=eff_hole_d,
        )
        return part, holes, sh

    if wt == "fastener_preview":
        part = build_fastener_shape(
            fastener_type=str(params.get("fastener_type", "shcs_bolt")),
            thread_size=str(params.get("thread_size", hole_spec["thread_size"] if hole_spec else "M3")),
            length_mm=float(params.get("fastener_length", 12.0)),
        )
        return part, [], float(params.get("fastener_length", 12.0))

    raise ValueError(f"Unknown parametric wizard: {wizard_type}")


def build_wizard_part(
    wizard_type: str,
    params: dict[str, Any],
    hole_tolerance_mm: float = 0.0,
) -> bd.Part:
    """Backward-compatible wrapper returning only the B-Rep Part."""
    part, _, _ = build_wizard_part_with_meta(
        wizard_type=wizard_type,
        params=params,
        hole_spec=None,
        hole_tolerance_mm=hole_tolerance_mm,
    )
    return part
