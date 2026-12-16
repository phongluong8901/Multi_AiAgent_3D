"""Parametric Wizards for rapid robotics and enclosure CAD generation.

Supports:
- plate: Rounded mounting plate with 4 corner holes
- spur_gear: Parametric spur gear with teeth, bore, and optional hub
- extrusion: Aluminum T-slot profile (2020 / 3030)
- servo_mount: U-bracket / flanged servo mount (STS3215 / MG996R)
- enclosure: Electronics enclosure with walls, PCB standoffs, USB cutout, and snap tabs
"""

from __future__ import annotations

import math
from typing import Any

import build123d as bd

from .parametric_cad import build_sample_plate


def build_spur_gear(
    module: float = 2.0,
    teeth: int = 20,
    thickness: float = 8.0,
    bore_diameter: float = 5.0,
    hole_tolerance_mm: float = 0.0,
) -> bd.Part:
    """Generate a parametric spur gear with trapezoidal involute-approximated teeth."""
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
        # 4 profile vertices per tooth: root_start -> tip_start -> tip_end -> root_end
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

    return builder.part


def build_aluminum_extrusion(
    profile_size: int = 20,
    length: float = 150.0,
    hole_tolerance_mm: float = 0.0,
) -> bd.Part:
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

        # Cut 4 T-slots along X+ / X- / Y+ / Y-
        for angle in (0, 90, 180, 270):
            rad = math.radians(angle)
            cx = math.cos(rad)
            cy = math.sin(rad)
            # Outer neck
            neck_dist = size / 2.0 - slot_d / 2.0
            if angle in (0, 180):
                with bd.Locations((cx * neck_dist, 0, 0)):
                    bd.Box(slot_d + 0.5, slot_w, length + 2.0, mode=bd.Mode.SUBTRACT)
                # Inner T-pocket
                pocket_dist = size / 2.0 - slot_d + inner_d / 2.0
                with bd.Locations((cx * pocket_dist, 0, 0)):
                    bd.Box(inner_d, inner_w, length + 2.0, mode=bd.Mode.SUBTRACT)
            else:
                with bd.Locations((0, cy * neck_dist, 0)):
                    bd.Box(slot_w, slot_d + 0.5, length + 2.0, mode=bd.Mode.SUBTRACT)
                pocket_dist = size / 2.0 - slot_d + inner_d / 2.0
                with bd.Locations((0, cy * pocket_dist, 0)):
                    bd.Box(inner_w, inner_d, length + 2.0, mode=bd.Mode.SUBTRACT)

    return builder.part


def build_servo_mount(
    servo_model: str = "STS3215",
    wall_thickness: float = 3.5,
    hole_tolerance_mm: float = 0.2,
) -> bd.Part:
    """Generate a flanged U-bracket servo mount sized for STS3215 or MG996R."""
    if servo_model.upper() == "MG996R":
        body_l, body_w, body_h = 40.7, 20.4, 38.0
        mount_dx, mount_dy = 24.5, 5.0
    else:
        # Feetech STS3215 default
        body_l, body_w, body_h = 45.6, 25.1, 35.4
        mount_dx, mount_dy = 26.5, 9.5

    outer_l = body_l + 2.0 * wall_thickness + 16.0  # Side flanges
    outer_w = body_w + 2.0 * wall_thickness
    base_h = wall_thickness
    collar_h = min(18.0, body_h * 0.55)
    m3_r = (3.0 + hole_tolerance_mm) / 2.0

    with bd.BuildPart() as builder:
        # Main U-collar housing
        bd.Box(body_l + 2.0 * wall_thickness, outer_w, collar_h)
        # Mounting flange tabs at base
        with bd.Locations((0, 0, -(collar_h - base_h) / 2.0)):
            bd.Box(outer_l, outer_w, base_h)
        # Cutout pocket for servo body
        with bd.Locations((0, 0, base_h / 2.0)):
            bd.Box(body_l, body_w, collar_h + 2.0, mode=bd.Mode.SUBTRACT)
        # 4 flange M3 mounting holes
        with bd.Locations(
            (mount_dx, mount_dy, 0),
            (-mount_dx, mount_dy, 0),
            (mount_dx, -mount_dy, 0),
            (-mount_dx, -mount_dy, 0),
        ):
            bd.Hole(radius=m3_r)

    return builder.part


def build_snap_enclosure(
    length: float = 75.0,
    width: float = 48.0,
    height: float = 24.0,
    wall_thickness: float = 2.4,
    standoff_height: float = 5.0,
    pcb_hole_dx: float = 46.5,
    pcb_hole_dy: float = 23.0,
    hole_tolerance_mm: float = 0.2,
) -> bd.Part:
    """Generate a parametric snap-fit PCB enclosure with internal standoffs and USB cutout."""
    inner_l = max(20.0, length - 2.0 * wall_thickness)
    inner_w = max(16.0, width - 2.0 * wall_thickness)
    floor_t = wall_thickness
    sx = min(pcb_hole_dx / 2.0, inner_l / 2.0 - 4.0)
    sy = min(pcb_hole_dy / 2.0, inner_w / 2.0 - 4.0)
    screw_r = (2.5 + hole_tolerance_mm) / 2.0

    with bd.BuildPart() as builder:
        # Outer shell
        bd.Box(length, width, height)
        bd.fillet(builder.edges().filter_by(bd.Axis.Z), radius=min(3.5, wall_thickness * 1.4))

        # Hollow cavity
        cavity_h = height - floor_t
        with bd.Locations((0, 0, floor_t / 2.0 + 0.5)):
            bd.Box(inner_l, inner_w, cavity_h + 1.0, mode=bd.Mode.SUBTRACT)

        # 4 internal PCB standoffs
        standoff_z = -height / 2.0 + floor_t + standoff_height / 2.0
        for px, py in ((sx, sy), (-sx, sy), (sx, -sy), (-sx, -sy)):
            with bd.Locations((px, py, standoff_z)):
                bd.Cylinder(radius=3.0, height=standoff_height)
                bd.Cylinder(
                    radius=screw_r,
                    height=standoff_height + 0.5,
                    mode=bd.Mode.SUBTRACT,
                )

        # USB-C / Micro-USB side cutout on -X wall
        usb_z = -height / 2.0 + floor_t + standoff_height + 3.5
        with bd.Locations((-length / 2.0, 0, usb_z)):
            bd.Box(wall_thickness * 3.0, 12.0, 7.0, mode=bd.Mode.SUBTRACT)

        # Two snap-fit lip ledges on +Y and -Y walls near top rim
        rim_z = height / 2.0 - 2.5
        for sign in (-1.0, 1.0):
            with bd.Locations((0, sign * (inner_w / 2.0 - 0.6), rim_z)):
                bd.Box(min(18.0, inner_l * 0.3), 1.2, 2.0)

    return builder.part


def build_wizard_part(
    wizard_type: str,
    params: dict[str, Any],
    hole_tolerance_mm: float = 0.0,
) -> bd.Part:
    """Dispatch wizard name to the corresponding build123d generator."""
    wt = wizard_type.lower().strip()
    if wt == "plate":
        return build_sample_plate(
            length=float(params.get("length", 100.0)),
            width=float(params.get("width", 60.0)),
            thickness=float(params.get("thickness", 4.0)),
            hole_diameter=float(params.get("hole_diameter", 3.2)),
            fillet_radius=float(params.get("fillet_radius", 4.0)),
            hole_tolerance_mm=hole_tolerance_mm,
        )
    if wt == "spur_gear":
        return build_spur_gear(
            module=float(params.get("module", 2.0)),
            teeth=int(params.get("teeth", 20)),
            thickness=float(params.get("thickness", 8.0)),
            bore_diameter=float(params.get("bore_diameter", 5.0)),
            hole_tolerance_mm=hole_tolerance_mm,
        )
    if wt == "extrusion":
        return build_aluminum_extrusion(
            profile_size=int(params.get("profile_size", 20)),
            length=float(params.get("length", 150.0)),
            hole_tolerance_mm=hole_tolerance_mm,
        )
    if wt == "servo_mount":
        return build_servo_mount(
            servo_model=str(params.get("servo_model", "STS3215")),
            wall_thickness=float(params.get("wall_thickness", 3.5)),
            hole_tolerance_mm=hole_tolerance_mm,
        )
    if wt == "enclosure":
        return build_snap_enclosure(
            length=float(params.get("length", 75.0)),
            width=float(params.get("width", 48.0)),
            height=float(params.get("height", 24.0)),
            wall_thickness=float(params.get("wall_thickness", 2.4)),
            standoff_height=float(params.get("standoff_height", 5.0)),
            pcb_hole_dx=float(params.get("pcb_hole_dx", 46.5)),
            pcb_hole_dy=float(params.get("pcb_hole_dy", 23.0)),
            hole_tolerance_mm=hole_tolerance_mm,
        )
    raise ValueError(f"Unknown parametric wizard: {wizard_type}")
