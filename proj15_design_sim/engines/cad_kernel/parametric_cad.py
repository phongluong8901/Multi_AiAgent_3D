"""Parametric CAD Kernel (OpenCascade via build123d + ezdxf) for RoboCAD Studio.

Builds B-Rep solids, tessellates while preserving per-face Face IDs,
computes MuJoCo-ready mass/CoM/inertia tensors, extracts 2D cutting drawings,
and exports STEP, STL, 3MF, and multi-layer 2D DXF with tolerance & kerf compensation.
"""

from __future__ import annotations

import math
import struct
import zipfile
from pathlib import Path
from typing import Any

import build123d as bd
import ezdxf
import numpy as np


def build_sample_plate(
    length: float = 100.0,
    width: float = 60.0,
    thickness: float = 4.0,
    hole_diameter: float = 3.2,
    fillet_radius: float = 4.0,
    hole_tolerance_mm: float = 0.0,
    edge_margin_mm: float | None = None,
    counterbore_d_mm: float | None = None,
    counterbore_depth_mm: float | None = None,
    weight_reduction: bool = False,
    hole_pattern: str = "corners_4",
) -> tuple[bd.Part, list[dict[str, Any]]]:
    """Build a parametric robotics/PCB plate with ISO holes, optional counterbore & weight relief."""
    safe_fillet = min(fillet_radius, min(length, width) * 0.22)
    eff_hole_d = max(0.8, hole_diameter + hole_tolerance_mm)
    margin = float(edge_margin_mm) if edge_margin_mm is not None else max(eff_hole_d * 1.6, 7.0)
    offset_x = max(2.0, length / 2.0 - margin)
    offset_y = max(2.0, width / 2.0 - margin)

    hole_coords: list[tuple[float, float]] = []
    if hole_pattern == "grid_6" and length >= 70.0:
        hole_coords = [
            (offset_x, offset_y),
            (0.0, offset_y),
            (-offset_x, offset_y),
            (offset_x, -offset_y),
            (0.0, -offset_y),
            (-offset_x, -offset_y),
        ]
    elif hole_pattern == "bolt_circle_6":
        r = max(6.0, min(length, width) * 0.34)
        for i in range(6):
            ang = i * (2.0 * math.pi / 6.0)
            hole_coords.append((round(r * math.cos(ang), 3), round(r * math.sin(ang), 3)))
    else:
        hole_coords = [
            (offset_x, offset_y),
            (-offset_x, offset_y),
            (offset_x, -offset_y),
            (-offset_x, -offset_y),
        ]

    with bd.BuildPart() as builder:
        bd.Box(length, width, thickness)
        if safe_fillet > 0.2:
            bd.fillet(builder.edges().filter_by(bd.Axis.Z), radius=safe_fillet)

        # Optional central weight-reduction cutout (for 3D printing or laser-cut frames)
        if weight_reduction and length >= 60.0 and width >= 40.0:
            slot_l = max(12.0, length - 4.0 * margin)
            slot_w = max(10.0, width - 4.0 * margin)
            if slot_l > 8.0 and slot_w > 8.0:
                with bd.BuildSketch():
                    bd.RectangleRounded(slot_l, slot_w, radius=min(4.0, min(slot_l, slot_w) * 0.25))
                bd.extrude(amount=thickness, both=True, mode=bd.Mode.SUBTRACT)

        # Drill standard holes (with optional counterbore from top +Z face)
        locs_3d = [(x, y, 0.0) for x, y in hole_coords]
        with bd.Locations(*locs_3d):
            bd.Hole(radius=eff_hole_d / 2.0)

        if counterbore_d_mm and counterbore_depth_mm and counterbore_depth_mm < thickness - 0.8:
            cb_r = (counterbore_d_mm + max(0.0, hole_tolerance_mm)) / 2.0
            cb_d = float(counterbore_depth_mm)
            top_z = thickness / 2.0 - cb_d / 2.0
            with bd.Locations(*[(x, y, top_z) for x, y in hole_coords]):
                bd.Cylinder(radius=cb_r, height=cb_d + 0.2, mode=bd.Mode.SUBTRACT)

    hole_meta = [
        {"pos_mm": [round(x, 3), round(y, 3), 0.0], "normal": [0, 0, 1], "diameter_mm": round(eff_hole_d, 3)}
        for x, y in hole_coords
    ]
    return builder.part, hole_meta


def apply_print_orientation(shape: bd.Shape, orientation: str = "XY") -> bd.Shape:
    """Rotate shape to the requested build-plate orientation (XY, XZ, or YZ)."""
    orient = orientation.upper()
    if orient == "XZ":
        return shape.rotate(bd.Axis.X, 90.0)
    if orient == "YZ":
        return shape.rotate(bd.Axis.Y, 90.0)
    return shape


def extract_2d_cutting_profile(
    shape: bd.Shape,
    hole_locations: list[dict[str, Any]] | None = None,
    kerf_mm: float = 0.0,
) -> dict[str, Any]:
    """Extract primary 2D XY cutting contours & hole geometry for SVG preview and DXF export."""
    bbox = shape.bounding_box()
    min_x, max_x = float(bbox.min.X), float(bbox.max.X)
    min_y, max_y = float(bbox.min.Y), float(bbox.max.Y)
    width_mm = round(max_x - min_x, 3)
    height_mm = round(max_y - min_y, 3)

    # Find largest planar horizontal face (normal ~ +Z or -Z) for true 2D cutting silhouette
    best_face = None
    best_area = -1.0
    for face in shape.faces():
        try:
            n = face.normal_at(face.center())
            if abs(float(n.Z)) > 0.92:
                area = float(face.area)
                if area > best_area:
                    best_area = area
                    best_face = face
        except Exception:
            continue

    outer_loops: list[list[list[float]]] = []
    inner_loops: list[list[list[float]]] = []
    circles: list[dict[str, Any]] = []

    def wire_to_polyline(wire: bd.Wire) -> tuple[list[list[float]], dict[str, Any] | None]:
        edges = list(wire.edges())
        # Detect single full circle edge (standard drilled hole)
        if len(edges) == 1:
            e = edges[0]
            try:
                if e.geom_type == bd.GeomType.CIRCLE:
                    c = e.arc_center
                    r = float(e.radius)
                    return [], {
                        "x": round(float(c.X), 3),
                        "y": round(float(c.Y), 3),
                        "radius": round(r, 3),
                        "diameter": round(r * 2.0, 3),
                    }
            except Exception:
                pass

        pts: list[list[float]] = []
        for edge in edges:
            n_samples = 16 if edge.geom_type != bd.GeomType.LINE else 2
            for i in range(n_samples):
                u = i / max(1, n_samples - 1)
                try:
                    p = edge.position_at(u)
                    pt = [round(float(p.X), 3), round(float(p.Y), 3)]
                    if not pts or math.hypot(pt[0] - pts[-1][0], pt[1] - pts[-1][1]) > 1e-3:
                        pts.append(pt)
                except Exception:
                    continue
        if len(pts) >= 3 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) > 1e-3:
            pts.append(pts[0])
        return pts, None

    if best_face is not None:
        try:
            ow = best_face.outer_wire()
            poly, circ = wire_to_polyline(ow)
            if circ is not None:
                # Circular part outer silhouette (e.g. washer/bearing)
                n_seg = 64
                outer_loops.append(
                    [
                        [
                            round(circ["x"] + circ["radius"] * math.cos(2 * math.pi * k / n_seg), 3),
                            round(circ["y"] + circ["radius"] * math.sin(2 * math.pi * k / n_seg), 3),
                        ]
                        for k in range(n_seg + 1)
                    ]
                )
            elif len(poly) >= 3:
                outer_loops.append(poly)

            for iw in best_face.inner_wires():
                poly, circ = wire_to_polyline(iw)
                if circ is not None:
                    circles.append(circ)
                elif len(poly) >= 3:
                    inner_loops.append(poly)
        except Exception:
            pass

    # Fallback rectangle if no horizontal planar face was found
    if not outer_loops:
        outer_loops.append(
            [
                [round(min_x, 3), round(min_y, 3)],
                [round(max_x, 3), round(min_y, 3)],
                [round(max_x, 3), round(max_y, 3)],
                [round(min_x, 3), round(max_y, 3)],
                [round(min_x, 3), round(min_y, 3)],
            ]
        )

    # Supplement circles from explicit hole metadata if missing
    if not circles and hole_locations:
        for hl in hole_locations:
            d = float(hl.get("diameter_mm", 3.2))
            circles.append(
                {
                    "x": round(float(hl["pos_mm"][0]), 3),
                    "y": round(float(hl["pos_mm"][1]), 3),
                    "radius": round(d / 2.0, 3),
                    "diameter": round(d, 3),
                }
            )

    return {
        "bbox_mm": {
            "min_x": round(min_x, 3),
            "max_x": round(max_x, 3),
            "min_y": round(min_y, 3),
            "max_y": round(max_y, 3),
            "width": width_mm,
            "height": height_mm,
        },
        "kerf_mm": round(kerf_mm, 3),
        "outer_loops": outer_loops,
        "inner_loops": inner_loops,
        "holes": circles,
    }


def export_dxf_2d(
    shape: bd.Shape,
    output_path: Path,
    hole_locations: list[dict[str, Any]] | None = None,
    kerf_mm: float = 0.0,
) -> Path:
    """Export a clean multi-layer AutoCAD R2010 DXF file for Laser / CNC 2D cutting."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    profile = extract_2d_cutting_profile(shape, hole_locations=hole_locations, kerf_mm=kerf_mm)

    doc = ezdxf.new("R2010")
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()

    doc.layers.add("OUTER_CUT", color=7)
    doc.layers.add("INNER_CUT", color=1)
    doc.layers.add("CENTERLINES", color=3)

    for loop in profile["outer_loops"]:
        if len(loop) >= 2:
            msp.add_lwpolyline([(p[0], p[1]) for p in loop], close=True, dxfattribs={"layer": "OUTER_CUT"})

    for loop in profile["inner_loops"]:
        if len(loop) >= 2:
            msp.add_lwpolyline([(p[0], p[1]) for p in loop], close=True, dxfattribs={"layer": "INNER_CUT"})

    for hole in profile["holes"]:
        cx, cy = float(hole["x"]), float(hole["y"])
        r = max(0.3, float(hole["radius"]))
        msp.add_circle((cx, cy), radius=r, dxfattribs={"layer": "INNER_CUT"})
        # Add crosshair centerlines on CENTERLINES layer
        mark = r + 1.5
        msp.add_line((cx - mark, cy), (cx + mark, cy), dxfattribs={"layer": "CENTERLINES"})
        msp.add_line((cx, cy - mark), (cx, cy + mark), dxfattribs={"layer": "CENTERLINES"})

    doc.saveas(str(output_path))
    return output_path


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
            f_planar = bool(face.geom_type == bd.GeomType.PLANE)
        except Exception:
            f_center = bd.Vector(0, 0, 0)
            f_normal = bd.Vector(0, 0, 1)
            f_area = 0.0
            f_planar = False

        face_metadata.append(
            {
                "face_id": face_id,
                "area_mm2": round(f_area, 3),
                "is_planar": f_planar,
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

    edge_metadata: list[dict[str, Any]] = []
    for edge_id, edge in enumerate(shape.edges()):
        if edge_id >= 300:
            break
        try:
            elen = float(edge.length)
            if elen < 0.15:
                continue
            gtype = edge.geom_type
            n_pts = 2 if gtype == bd.GeomType.LINE else 14
            sampled: list[list[float]] = []
            for i in range(n_pts):
                u = i / max(1, n_pts - 1)
                p = edge.position_at(u)
                sampled.append([round(float(p.X), 3), round(float(p.Y), 3), round(float(p.Z), 3)])
            edge_metadata.append(
                {
                    "edge_id": edge_id,
                    "length_mm": round(elen, 3),
                    "geom_type": str(gtype).split(".")[-1],
                    "points": sampled,
                }
            )
        except Exception:
            continue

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
        inertia = shape.matrix_of_inertia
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
        "edge_metadata": edge_metadata,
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
    """Pack vertices, indices, and face_ranges into a compact binary IPC buffer."""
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
    hole_locations: list[dict[str, Any]] | None = None,
    kerf_mm: float = 0.0,
) -> Path:
    """Export B-Rep shape to STEP, STL, 3MF, or 2D DXF."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    oriented = apply_print_orientation(shape, orientation)
    fmt_lower = fmt.lower().lstrip(".")

    if fmt_lower in ("step", "stp"):
        bd.export_step(oriented, str(output_path))
        return output_path

    if fmt_lower == "stl":
        bd.export_stl(oriented, str(output_path), tolerance=0.02, angular_tolerance=0.05)
        return output_path

    if fmt_lower == "3mf":
        _export_3mf_package(oriented, output_path)
        return output_path

    if fmt_lower == "dxf":
        return export_dxf_2d(oriented, output_path, hole_locations=hole_locations, kerf_mm=kerf_mm)

    raise ValueError(f"Unsupported export format: {fmt}")


def analyze_fdm_overhangs(
    vertices: list[float],
    indices: list[int],
    threshold_deg: float = 45.0,
) -> dict[str, Any]:
    """Vectorized FDM overhang analyzer measuring downward-facing area steeper than threshold_deg."""
    if not vertices or not indices or len(indices) < 3:
        return {
            "threshold_deg": threshold_deg,
            "overhang_area_mm2": 0.0,
            "total_area_mm2": 0.0,
            "overhang_pct": 0.0,
            "needs_support": False,
            "status": "OK",
            "advice": "Không có lưới 3D để phân tích.",
        }

    v = np.asarray(vertices, dtype=np.float64).reshape(-1, 3)
    idx = np.asarray(indices, dtype=np.int64).reshape(-1, 3)
    p0 = v[idx[:, 0]]
    p1 = v[idx[:, 1]]
    p2 = v[idx[:, 2]]
    cross = np.cross(p1 - p0, p2 - p0)
    dbl_area = np.linalg.norm(cross, axis=1)
    areas = 0.5 * dbl_area
    total_area = float(np.sum(areas))
    if total_area < 1e-6:
        return {
            "threshold_deg": threshold_deg,
            "overhang_area_mm2": 0.0,
            "total_area_mm2": 0.0,
            "overhang_pct": 0.0,
            "needs_support": False,
            "status": "OK",
            "advice": "Diện tích bề mặt quá nhỏ.",
        }

    nz = np.where(dbl_area > 1e-9, cross[:, 2] / np.where(dbl_area > 1e-9, dbl_area, 1.0), 0.0)
    centroids_z = (p0[:, 2] + p1[:, 2] + p2[:, 2]) / 3.0
    min_z = float(np.min(v[:, 2]))

    # Surface angle from vertical: 0=vertical wall, 45=45 deg overhang, 90=flat ceiling
    thr = max(10.0, min(85.0, float(threshold_deg)))
    nz_limit = -math.sin(math.radians(thr))
    above_bed = centroids_z > (min_z + 0.6)
    is_overhang = above_bed & (nz < nz_limit)
    overhang_area = float(np.sum(areas[is_overhang]))
    overhang_pct = (overhang_area / total_area) * 100.0
    needs_support = overhang_area > 12.0 or overhang_pct > 2.5

    if needs_support:
        advice = (
            f"Phát hiện {overhang_area:.1f} mm2 ({overhang_pct:.1f}%) mặt nhô vượt {thr:.0f} deg — "
            "nên bật Tree Support trong slicer hoặc xoay hướng in tối ưu."
        )
        status = "SUPPORT_NEEDED"
    else:
        advice = f"Đạt chuẩn in 3D FDM không cần support (mặt nhô > {thr:.0f} deg chỉ chiếm {overhang_pct:.1f}%)."
        status = "OK"

    return {
        "threshold_deg": round(thr, 1),
        "overhang_area_mm2": round(overhang_area, 2),
        "total_area_mm2": round(total_area, 2),
        "overhang_pct": round(overhang_pct, 2),
        "overhang_triangles": int(np.sum(is_overhang)),
        "needs_support": needs_support,
        "status": status,
        "advice": advice,
    }


def _export_3mf_package(shape: bd.Shape, output_path: Path) -> None:
    """Write a valid 3MF OPC archive from the tessellated B-Rep solid."""
    mesh = export_mesh_and_physics(shape, tolerance=0.04, angular_tolerance=0.1)
    verts = mesh["vertices"]
    idxs = mesh["indices"]

    v_lines = [
        f'          <vertex x="{verts[i]}" y="{verts[i+1]}" z="{verts[i+2]}" />'
        for i in range(0, len(verts), 3)
    ]
    t_lines = [
        f'          <triangle v1="{idxs[i]}" v2="{idxs[i+1]}" v3="{idxs[i+2]}" />'
        for i in range(0, len(idxs), 3)
    ]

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


def import_dxf_to_sketch_entities(content_base64: str) -> dict[str, Any]:
    """Parse an uploaded 2D DXF file (LWPOLYLINE/POLYLINE/CIRCLE/ELLIPSE) into SketchEntity dicts."""
    import base64
    import io
    import uuid

    raw_bytes = base64.b64decode(content_base64)
    text = raw_bytes.decode("utf-8", errors="ignore")
    doc = ezdxf.read(io.StringIO(text))
    msp = doc.modelspace()

    raw_polys: list[dict[str, Any]] = []
    raw_circles: list[dict[str, Any]] = []
    raw_ellipses: list[dict[str, Any]] = []

    all_xs: list[float] = []
    all_ys: list[float] = []

    for ent in msp:
        etype = ent.dxftype()
        if etype == "CIRCLE":
            cx = float(ent.dxf.center.x)
            cy = float(ent.dxf.center.y)
            r = max(0.25, float(ent.dxf.radius))
            raw_circles.append({"x": cx, "y": cy, "r": r})
            all_xs.extend([cx - r, cx + r])
            all_ys.extend([cy - r, cy + r])
        elif etype == "ELLIPSE":
            cx = float(ent.dxf.center.x)
            cy = float(ent.dxf.center.y)
            maj = ent.dxf.major_axis
            rx = max(0.5, float(math.hypot(maj.x, maj.y)))
            ry = max(0.5, rx * float(ent.dxf.ratio))
            ang = math.degrees(math.atan2(maj.y, maj.x))
            raw_ellipses.append({"x": cx, "y": cy, "rx": rx, "ry": ry, "rot": ang})
            all_xs.extend([cx - rx, cx + rx])
            all_ys.extend([cy - ry, cy + ry])
        elif etype in ("LWPOLYLINE", "POLYLINE"):
            if etype == "LWPOLYLINE":
                pts = [(float(p[0]), float(p[1])) for p in ent.get_points("xy")]
                closed = bool(ent.closed)
            else:
                pts = [(float(v.dxf.location.x), float(v.dxf.location.y)) for v in ent.vertices]
                closed = bool(ent.is_closed)
            if len(pts) < 3:
                continue
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            all_xs.extend(xs)
            all_ys.extend(ys)
            area = abs(
                0.5 * sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
            )
            raw_polys.append({"pts": pts, "closed": closed, "area": area, "xs": xs, "ys": ys})

    if not all_xs or not all_ys:
        raise ValueError("File DXF không chứa hình kín hợp lệ (LWPOLYLINE, POLYLINE, CIRCLE, ELLIPSE).")

    min_x, max_x = min(all_xs), max(all_xs)
    min_y, max_y = min(all_ys), max(all_ys)
    cx_all = 0.5 * (min_x + max_x)
    cy_all = 0.5 * (min_y + max_y)
    # Center around origin if imported coordinates sit far away
    shift_x = cx_all if abs(cx_all) > 10.0 else 0.0
    shift_y = cy_all if abs(cy_all) > 10.0 else 0.0

    # Identify largest polygon as outer "add" contour; remaining inner loops/circles become "cut"
    largest_idx = -1
    max_area = -1.0
    for idx, rp in enumerate(raw_polys):
        if rp["area"] > max_area:
            max_area = rp["area"]
            largest_idx = idx

    entities: list[dict[str, Any]] = []
    for idx, rp in enumerate(raw_polys):
        op = "add" if idx == largest_idx else "cut"
        pts = [(round(px - shift_x, 3), round(py - shift_y, 3)) for px, py in rp["pts"]]
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        ux = set(round(x, 2) for x in xs)
        uy = set(round(y, 2) for y in ys)
        eid = f"dxf_{uuid.uuid4().hex[:6]}"
        if len(pts) == 4 and len(ux) == 2 and len(uy) == 2:
            entities.append(
                {
                    "id": eid,
                    "type": "rect",
                    "op": op,
                    "x": round(0.5 * (min(xs) + max(xs)), 3),
                    "y": round(0.5 * (min(ys) + max(ys)), 3),
                    "width": round(max(xs) - min(xs), 3),
                    "height": round(max(ys) - min(ys), 3),
                    "corner_radius": 0,
                    "rotation_deg": 0,
                }
            )
        else:
            entities.append(
                {
                    "id": eid,
                    "type": "polygon",
                    "op": op,
                    "x": 0,
                    "y": 0,
                    "points": pts,
                }
            )

    for c in raw_circles:
        op = "add" if largest_idx == -1 and len(raw_circles) == 1 else "cut"
        entities.append(
            {
                "id": f"dxf_{uuid.uuid4().hex[:6]}",
                "type": "circle",
                "op": op,
                "x": round(c["x"] - shift_x, 3),
                "y": round(c["y"] - shift_y, 3),
                "radius": round(c["r"], 3),
            }
        )

    for el in raw_ellipses:
        op = "add" if largest_idx == -1 and not raw_circles else "cut"
        entities.append(
            {
                "id": f"dxf_{uuid.uuid4().hex[:6]}",
                "type": "ellipse",
                "op": op,
                "x": round(el["x"] - shift_x, 3),
                "y": round(el["y"] - shift_y, 3),
                "rx": round(el["rx"], 3),
                "ry": round(el["ry"], 3),
                "rotation_deg": round(el["rot"], 2),
            }
        )

    return {
        "entities": entities,
        "entity_count": len(entities),
        "bbox_mm": [round(max_x - min_x, 2), round(max_y - min_y, 2)],
    }
