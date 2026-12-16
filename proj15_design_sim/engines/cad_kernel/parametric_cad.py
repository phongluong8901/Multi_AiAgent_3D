"""Parametric CAD Kernel (OpenCascade via build123d) for RoboCAD Studio.

Builds B-Rep solids, tessellates while preserving per-face Face IDs,
computes MuJoCo-ready mass/CoM/inertia tensors, and exports STEP/STL/3MF
with automatic 3D-printing hole tolerance compensation and orientation.
"""

from __future__ import annotations

import math
import struct
import zipfile
from pathlib import Path
from typing import Any

import build123d as bd
import numpy as np


def build_sample_plate(
    length: float = 100.0,
    width: float = 60.0,
    thickness: float = 4.0,
    hole_diameter: float = 3.2,
    fillet_radius: float = 4.0,
    hole_tolerance_mm: float = 0.0,
) -> bd.Part:
    """Build a parametric robotics/PCB mounting plate with corner fillets and 4 holes."""
    safe_fillet = min(fillet_radius, min(length, width) * 0.2)
    eff_hole_d = max(0.8, hole_diameter + hole_tolerance_mm)
    margin = max(eff_hole_d * 1.4, 7.0)
    offset_x = max(1.0, length / 2.0 - margin)
    offset_y = max(1.0, width / 2.0 - margin)

    with bd.BuildPart() as builder:
        bd.Box(length, width, thickness)
        if safe_fillet > 0.2:
            bd.fillet(builder.edges().filter_by(bd.Axis.Z), radius=safe_fillet)
        with bd.Locations(
            (offset_x, offset_y, 0),
            (-offset_x, offset_y, 0),
            (offset_x, -offset_y, 0),
            (-offset_x, -offset_y, 0),
        ):
            bd.Hole(radius=eff_hole_d / 2.0)
    return builder.part


def apply_print_orientation(shape: bd.Shape, orientation: str = "XY") -> bd.Shape:
    """Rotate shape to the requested build-plate orientation (XY, XZ, or YZ)."""
    orient = orientation.upper()
    if orient == "XZ":
        return shape.rotate(bd.Axis.X, 90.0)
    if orient == "YZ":
        return shape.rotate(bd.Axis.Y, 90.0)
    return shape


def export_mesh_and_physics(
    shape: bd.Shape,
    density_g_cm3: float = 1.24,
    infill: float = 0.4,
    is_solid_metal: bool = False,
    calibration_mass_factor: float = 1.0,
    tolerance: float = 0.08,
    angular_tolerance: float = 0.15,
) -> dict[str, Any]:
    """Tessellate a B-Rep shape preserving Face IDs and compute MuJoCo physics."""
    vertices: list[float] = []
    indices: list[int] = []
    face_ranges: list[list[int]] = []  # [start_triangle, triangle_count, face_id]
    face_metadata: list[dict[str, Any]] = []

    v_offset = 0
    tri_offset = 0

    for face_id, face in enumerate(shape.faces()):
        verts, tris = face.tessellate(
            tolerance=tolerance,
            angular_tolerance=angular_tolerance,
        )
        if not verts or not tris:
            continue

        for v in verts:
            vertices.extend([round(float(v.X), 4), round(float(v.Y), 4), round(float(v.Z), 4)])
        for t in tris:
            indices.extend([int(t[0] + v_offset), int(t[1] + v_offset), int(t[2] + v_offset)])

        face_ranges.append([tri_offset, len(tris), face_id])

        try:
            f_center = face.center()
            f_normal = face.normal_at(f_center)
            f_area = float(face.area)
        except Exception:
            f_center = bd.Vector(0, 0, 0)
            f_normal = bd.Vector(0, 0, 1)
            f_area = 0.0

        face_metadata.append(
            {
                "face_id": face_id,
                "area_mm2": round(f_area, 3),
                "center_mm": [
                    round(float(f_center.X), 3),
                    round(float(f_center.Y), 3),
                    round(float(f_center.Z), 3),
                ],
                "normal": [
                    round(float(f_normal.X), 4),
                    round(float(f_normal.Y), 4),
                    round(float(f_normal.Z), 4),
                ],
            }
        )

        v_offset += len(verts)
        tri_offset += len(tris)

    # Effective density: solid metal is 100%, 3D print accounts for walls + infill + calibration
    base_density = (
        density_g_cm3
        if is_solid_metal
        else density_g_cm3 * (0.25 + 0.75 * max(0.05, min(1.0, infill)))
    )
    effective_density = base_density * max(0.2, calibration_mass_factor)

    volume_mm3 = max(1e-6, float(shape.volume))
    volume_cm3 = volume_mm3 / 1000.0
    mass_kg = (volume_cm3 * effective_density) / 1000.0

    com = shape.center()
    bbox = shape.bounding_box()
    dims = [
        round(float(bbox.max.X - bbox.min.X), 3),
        round(float(bbox.max.Y - bbox.min.Y), 3),
        round(float(bbox.max.Z - bbox.min.Z), 3),
    ]

    try:
        inertia = shape.matrix_of_inertia  # OCCT units: mm^5
        # (g/cm^3) * (mm^5) -> kg*m^2: multiply by 1e-12
        scale_inertia = effective_density * 1e-12
        fullinertia = [
            round(float(inertia[0][0]) * scale_inertia, 9),
            round(float(inertia[1][1]) * scale_inertia, 9),
            round(float(inertia[2][2]) * scale_inertia, 9),
            round(float(inertia[0][1]) * scale_inertia, 9),
            round(float(inertia[0][2]) * scale_inertia, 9),
            round(float(inertia[1][2]) * scale_inertia, 9),
        ]
    except Exception:
        # Fallback to bounding-box cuboid inertia
        lx, ly, lz = dims[0] / 1000.0, dims[1] / 1000.0, dims[2] / 1000.0
        fullinertia = [
            round(mass_kg * (ly * ly + lz * lz) / 12.0, 9),
            round(mass_kg * (lx * lx + lz * lz) / 12.0, 9),
            round(mass_kg * (lx * lx + ly * ly) / 12.0, 9),
            0.0,
            0.0,
            0.0,
        ]

    return {
        "vertices": vertices,
        "indices": indices,
        "face_ranges": face_ranges,
        "face_metadata": face_metadata,
        "physics": {
            "mass_kg": round(mass_kg, 6),
            "volume_cm3": round(volume_cm3, 4),
            "surface_area_cm2": round(float(shape.area) / 100.0, 4),
            "com_mm": [
                round(float(com.X), 3),
                round(float(com.Y), 3),
                round(float(com.Z), 3),
            ],
            "bbox_min_mm": [
                round(float(bbox.min.X), 3),
                round(float(bbox.min.Y), 3),
                round(float(bbox.min.Z), 3),
            ],
            "bbox_max_mm": [
                round(float(bbox.max.X), 3),
                round(float(bbox.max.Y), 3),
                round(float(bbox.max.Z), 3),
            ],
            "dimensions_mm": dims,
            "mujoco_fullinertia": fullinertia,
        },
    }


def pack_mesh_binary(mesh_data: dict[str, Any]) -> bytes:
    """Pack vertices, indices, and face_ranges into a compact binary IPC buffer.

    Format (little-endian):
      Header: 4s magic ('RCAD'), 3I (num_floats, num_indices, num_face_ranges)
      Body:   float32[num_floats], uint32[num_indices], uint32[num_face_ranges * 3]
    """
    verts = np.asarray(mesh_data["vertices"], dtype="<f4")
    idxs = np.asarray(mesh_data["indices"], dtype="<u4")
    ranges = np.asarray(mesh_data["face_ranges"], dtype="<u4").reshape(-1)
    header = struct.pack("<4sIII", b"RCAD", len(verts), len(idxs), len(mesh_data["face_ranges"]))
    return header + verts.tobytes() + idxs.tobytes() + ranges.tobytes()


def export_part_file(
    shape: bd.Shape,
    output_path: Path,
    fmt: str = "stl",
    orientation: str = "XY",
) -> Path:
    """Export B-Rep shape to STEP, STL, or 3MF with optional print orientation."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    oriented = apply_print_orientation(shape, orientation)
    fmt_lower = fmt.lower().lstrip(".")

    if fmt_lower == "step" or fmt_lower == "stp":
        bd.export_step(oriented, str(output_path))
        return output_path

    if fmt_lower == "stl":
        bd.export_stl(oriented, str(output_path), tolerance=0.02, angular_tolerance=0.05)
        return output_path

    if fmt_lower == "3mf":
        _export_3mf_package(oriented, output_path)
        return output_path

    raise ValueError(f"Unsupported export format: {fmt}")


def _export_3mf_package(shape: bd.Shape, output_path: Path) -> None:
    """Write a valid 3MF OPC archive from the tessellated B-Rep solid."""
    mesh = export_mesh_and_physics(shape, tolerance=0.04, angular_tolerance=0.1)
    verts = mesh["vertices"]
    idxs = mesh["indices"]

    v_lines = []
    for i in range(0, len(verts), 3):
        v_lines.append(f'          <vertex x="{verts[i]}" y="{verts[i+1]}" z="{verts[i+2]}" />')

    t_lines = []
    for i in range(0, len(idxs), 3):
        t_lines.append(f'          <triangle v1="{idxs[i]}" v2="{idxs[i+1]}" v3="{idxs[i+2]}" />')

    model_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<model unit="millimeter" xml:lang="en-US" '
        'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n'
        "  <resources>\n"
        '    <object id="1" type="model">\n'
        "      <mesh>\n"
        "        <vertices>\n"
        + "\n".join(v_lines)
        + "\n        </vertices>\n"
        "        <triangles>\n"
        + "\n".join(t_lines)
        + "\n        </triangles>\n"
        "      </mesh>\n"
        "    </object>\n"
        "  </resources>\n"
        "  <build>\n"
        '    <item objectid="1" />\n'
        "  </build>\n"
        "</model>\n"
    )

    content_types = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n'
        '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />\n'
        '  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" />\n'
        "</Types>\n"
    )

    rels_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
        '  <Relationship Target="/3D/3dmodel.model" Id="rel0" '
        'Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel" />\n'
        "</Relationships>\n"
    )

    with zipfile.ZipFile(output_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", rels_xml)
        zf.writestr("3D/3dmodel.model", model_xml)


def load_step_shape(step_path: Path) -> bd.Shape:
    """Import an external .STEP file as a build123d Shape."""
    return bd.import_step(str(step_path))
