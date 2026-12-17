"""Interactive Sketch + Feature Tree B-Rep Evaluator (SolidWorks / AutoCAD 2D+3D style).

Supports:
  - 2D Sketch entities: rect, circle, slot, polygon, regular_polygon (3..12 sides), iso_hole
  - 3D SolidWorks Features:
      * extrude_boss  (multi-plane XY / XZ / YZ, offset, symmetric, inline cuts)
      * extrude_cut   (multi-plane XY / XZ / YZ, through-all or blind depth)
      * revolve_boss  (revolve 2D profile 10..360 deg around Z or X axis for hubs/pulleys/wheels)
      * hole_wizard   (ISO M2..M8, 7 fits incl. Counterbore & 90-deg Countersink, top/front/right face)
      * fillet        (vertical, top, bottom, or all edges)
      * chamfer       (top, bottom, or vertical edges)
      * shell         (hollow solid with selectable opening face: top/bottom/front/right)
      * mirror        (XZ, YZ, or XY symmetry plane)
"""

from __future__ import annotations

import math
from typing import Any

import build123d as bd

from .standards import resolve_hole_spec


def _resolve_plane(plane_name: str, offset_mm: float = 0.0) -> bd.Plane:
    p = (plane_name or "XY").upper().strip()
    if p == "XZ":
        return bd.Plane.XZ.offset(offset_mm)
    if p == "YZ":
        return bd.Plane.YZ.offset(offset_mm)
    return bd.Plane.XY.offset(offset_mm)


def _build_sketch_face(
    entities: list[dict[str, Any]],
    plane: bd.Plane,
    operation_filter: str | None,
    material: dict[str, Any],
    process: str,
    apply_tolerance: bool,
    kerf_mm: float,
) -> tuple[bd.Sketch | None, list[dict[str, Any]]]:
    """Convert 2D sketch entities into a build123d Sketch on the requested plane."""
    filtered = [
        e
        for e in entities
        if operation_filter is None or e.get("op", "add") == operation_filter
    ]
    if not filtered:
        return None, []

    iso_holes: list[dict[str, Any]] = []
    add_entities = [e for e in filtered if e.get("op", "add") == "add"]
    cut_entities = [e for e in filtered if e.get("op", "add") == "cut"]

    if operation_filter == "cut":
        primary_list = filtered
        secondary_cuts: list[dict[str, Any]] = []
    else:
        primary_list = add_entities
        secondary_cuts = cut_entities

    if not primary_list:
        return None, []

    def draw_entity(ent: dict[str, Any], mode: bd.Mode) -> None:
        etype = ent.get("type", "rect")
        if etype == "rect":
            cx = float(ent.get("x", 0.0))
            cy = float(ent.get("y", 0.0))
            w = max(1.0, float(ent.get("width", 40.0)))
            h = max(1.0, float(ent.get("height", 30.0)))
            cr = max(0.0, min(float(ent.get("corner_radius", 0.0)), min(w, h) * 0.45))
            rot = float(ent.get("rotation_deg", 0.0))
            with bd.Locations(bd.Location((cx, cy, 0.0), (0.0, 0.0, rot))):
                if cr > 0.2:
                    bd.RectangleRounded(w, h, radius=cr, mode=mode)
                else:
                    bd.Rectangle(w, h, mode=mode)
        elif etype == "circle":
            cx = float(ent.get("x", 0.0))
            cy = float(ent.get("y", 0.0))
            r = max(0.4, float(ent.get("radius", 10.0)))
            with bd.Locations((cx, cy, 0.0)):
                bd.Circle(radius=r, mode=mode)
        elif etype == "regular_polygon":
            cx = float(ent.get("x", 0.0))
            cy = float(ent.get("y", 0.0))
            r = max(1.0, float(ent.get("radius", 12.0)))
            sides = max(3, min(16, int(ent.get("sides", 6))))
            rot = float(ent.get("rotation_deg", 0.0))
            with bd.Locations(bd.Location((cx, cy, 0.0), (0.0, 0.0, rot))):
                bd.RegularPolygon(radius=r, side_count=sides, mode=mode)
        elif etype == "slot":
            cx = float(ent.get("x", 0.0))
            cy = float(ent.get("y", 0.0))
            length = max(2.0, float(ent.get("length", 24.0)))
            height = max(1.0, float(ent.get("height", 6.0)))
            rot = float(ent.get("rotation_deg", 0.0))
            with bd.Locations(bd.Location((cx, cy, 0.0), (0.0, 0.0, rot))):
                bd.SlotOverall(width=max(length, height + 0.5), height=height, mode=mode)
        elif etype == "polygon":
            raw_pts = ent.get("points") or []
            pts: list[tuple[float, float]] = []
            for p in raw_pts:
                if len(p) >= 2:
                    pt = (round(float(p[0]), 3), round(float(p[1]), 3))
                    if not pts or math.hypot(pt[0] - pts[-1][0], pt[1] - pts[-1][1]) > 0.05:
                        pts.append(pt)
            if len(pts) >= 2 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) <= 0.05:
                pts.pop()
            if len(pts) >= 3:
                bd.Polygon(*pts, align=None, mode=mode)
        elif etype == "iso_hole":
            cx = float(ent.get("x", 0.0))
            cy = float(ent.get("y", 0.0))
            ts = str(ent.get("thread_size", "M3"))
            fit = str(ent.get("hole_fit", "clearance_normal"))
            hspec = resolve_hole_spec(
                thread_size=ts,
                hole_fit=fit,
                material=material,
                process=process,
                apply_tolerance=apply_tolerance,
                kerf_mm=kerf_mm,
            )
            r = hspec["final_hole_d_mm"] / 2.0
            with bd.Locations((cx, cy, 0.0)):
                bd.Circle(radius=r, mode=mode)
            iso_holes.append(
                {
                    "pos_mm": [round(cx, 3), round(cy, 3), 0.0],
                    "normal": [0, 0, 1],
                    "diameter_mm": hspec["final_hole_d_mm"],
                    "hole_spec": hspec,
                }
            )

    with bd.BuildSketch(plane) as sk:
        for ent in primary_list:
            draw_entity(ent, bd.Mode.ADD)
        for ent in secondary_cuts:
            draw_entity(ent, bd.Mode.SUBTRACT)

    return sk.sketch, iso_holes


def evaluate_feature_tree(
    sketches: list[dict[str, Any]],
    features: list[dict[str, Any]],
    material: dict[str, Any],
    process: str = "3d_print_fdm",
    apply_tolerance: bool = True,
    kerf_mm: float = 0.15,
) -> tuple[bd.Part | None, list[dict[str, Any]], float, list[dict[str, Any]]]:
    """Evaluate ordered SolidWorks 3D features on 2D sketches into a single B-Rep solid."""
    sketch_map = {s["id"]: s for s in sketches if "id" in s}
    current_part: bd.Part | None = None
    all_iso_holes: list[dict[str, Any]] = []
    primary_thickness = 4.0
    feature_log: list[dict[str, Any]] = []

    for feat in features:
        fid = str(feat.get("id", "feat"))
        ftype = str(feat.get("type", "")).lower().strip()
        if feat.get("suppressed", False):
            feature_log.append({"id": fid, "type": ftype, "status": "SUPPRESSED", "message": "Đã tạm ẩn"})
            continue

        try:
            if ftype == "extrude_boss":
                sk_id = feat.get("sketch_id")
                sk_def = sketch_map.get(sk_id)
                if not sk_def:
                    raise ValueError(f"Không tìm thấy bản phác thảo '{sk_id}'")
                height = max(0.5, float(feat.get("height_mm", 5.0)))
                offset_mm = float(feat.get("z_offset_mm", 0.0))
                plane_name = str(feat.get("plane", "XY")).upper()
                symmetric = bool(feat.get("symmetric", False))
                include_inline_cuts = bool(feat.get("apply_sketch_cuts", True))

                plane = _resolve_plane(plane_name, offset_mm)
                op_filter = None if include_inline_cuts else "add"
                sk_obj, holes = _build_sketch_face(
                    sk_def.get("entities", []),
                    plane=plane,
                    operation_filter=op_filter,
                    material=material,
                    process=process,
                    apply_tolerance=apply_tolerance,
                    kerf_mm=kerf_mm,
                )
                if sk_obj is None:
                    raise ValueError("Bản phác thảo chưa có hình tạo khối (Tạo khối / ADD) để đùn 3D")

                if symmetric:
                    solid = bd.extrude(sk_obj, amount=height / 2.0, both=True)
                    mid_z = offset_mm
                    top_z = offset_mm + height / 2.0
                else:
                    solid = bd.extrude(sk_obj, amount=height)
                    mid_z = offset_mm + height / 2.0
                    top_z = offset_mm + height

                if current_part is None:
                    current_part = solid
                    primary_thickness = height
                else:
                    current_part = current_part + solid

                if plane_name == "XY":
                    for h in holes:
                        h["pos_mm"][2] = round(mid_z, 3)
                        h["thickness_mm"] = height
                        all_iso_holes.append(h)
                        hspec = h["hole_spec"]
                        if hspec.get("counterbore_d_mm") and hspec.get("counterbore_depth_mm"):
                            cb_d = float(hspec["counterbore_depth_mm"])
                            if cb_d < height - 0.5:
                                cb_r = float(hspec["counterbore_d_mm"]) / 2.0
                                with bd.BuildPart() as cb_builder:
                                    with bd.Locations((h["pos_mm"][0], h["pos_mm"][1], top_z - cb_d / 2.0)):
                                        bd.Cylinder(radius=cb_r, height=cb_d + 0.2)
                                current_part = current_part - cb_builder.part

                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Đùn +{height:.1f} mm ({plane_name})",
                    }
                )

            elif ftype == "revolve_boss":
                sk_id = feat.get("sketch_id")
                sk_def = sketch_map.get(sk_id)
                if not sk_def:
                    raise ValueError(f"Không tìm thấy bản phác thảo '{sk_id}'")
                angle_deg = max(10.0, min(360.0, float(feat.get("angle_deg", 360.0))))
                rev_axis_name = str(feat.get("revolve_axis", "Z")).upper()

                # Sketch on XZ (X=radial distance >= 0, Y=vertical Z height) revolved around Z
                # Or Sketch on XY (Y=radial distance >= 0, X=axial length) revolved around X
                if rev_axis_name == "X":
                    plane = bd.Plane.XY
                    rev_axis = bd.Axis.X
                else:
                    plane = bd.Plane.XZ
                    rev_axis = bd.Axis.Z

                sk_obj, _ = _build_sketch_face(
                    sk_def.get("entities", []),
                    plane=plane,
                    operation_filter=None,
                    material=material,
                    process=process,
                    apply_tolerance=apply_tolerance,
                    kerf_mm=kerf_mm,
                )
                if sk_obj is None:
                    raise ValueError("Bản phác thảo chưa có tiết diện (Tạo khối) ở phía dương trục quay")

                solid = bd.revolve(sk_obj, axis=rev_axis, revolution_arc=angle_deg)
                if current_part is None:
                    current_part = solid
                else:
                    current_part = current_part + solid

                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Quay tròn {angle_deg:.0f} độ quanh trục {rev_axis_name}",
                    }
                )

            elif ftype == "extrude_cut":
                if current_part is None:
                    raise ValueError("Cần tạo khối 3D cơ sở trước khi dùng lệnh Cắt đùn")
                sk_id = feat.get("sketch_id")
                sk_def = sketch_map.get(sk_id)
                if not sk_def:
                    raise ValueError(f"Không tìm thấy bản phác thảo '{sk_id}'")
                through_all = bool(feat.get("through_all", True))
                depth = max(0.5, float(feat.get("depth_mm", 4.0)))
                plane_name = str(feat.get("plane", "XY")).upper()

                bbox = current_part.bounding_box()
                if plane_name == "XZ":
                    # Cut from front (-Y) through +Y
                    start_off = float(bbox.min.Y) - 0.5
                    span = max(1.0, float(bbox.max.Y - bbox.min.Y))
                    cut_plane = bd.Plane.XZ.offset(-start_off)
                    cut_amount = -(span + 2.0) if through_all else -(depth + 0.5)
                elif plane_name == "YZ":
                    # Cut from right (+X) through -X
                    start_off = float(bbox.max.X) + 0.5
                    span = max(1.0, float(bbox.max.X - bbox.min.X))
                    cut_plane = bd.Plane.YZ.offset(start_off)
                    cut_amount = -(span + 2.0) if through_all else -(depth + 0.5)
                else:
                    top_z = float(bbox.max.Z)
                    bot_z = float(bbox.min.Z)
                    span = max(1.0, top_z - bot_z)
                    cut_plane = bd.Plane.XY.offset(top_z + 0.5)
                    cut_amount = -(span + 2.0) if through_all else -(depth + 0.5)

                ents = sk_def.get("entities", [])
                has_explicit_cut = any(e.get("op") == "cut" for e in ents)
                target_ents = ents if has_explicit_cut else [{**e, "op": "cut"} for e in ents]

                sk_obj, holes = _build_sketch_face(
                    target_ents,
                    plane=cut_plane,
                    operation_filter="cut",
                    material=material,
                    process=process,
                    apply_tolerance=apply_tolerance,
                    kerf_mm=kerf_mm,
                )
                if sk_obj is None:
                    raise ValueError("Bản phác thảo cắt chưa có hình vẽ nào")

                cut_solid = bd.extrude(sk_obj, amount=cut_amount)
                current_part = current_part - cut_solid

                if plane_name == "XY":
                    for h in holes:
                        h["pos_mm"][2] = round((float(bbox.max.Z) + float(bbox.min.Z)) / 2.0, 3)
                        h["thickness_mm"] = span if through_all else depth
                        all_iso_holes.append(h)

                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Cắt xuyên suốt ({plane_name})" if through_all else f"Cắt sâu {depth:.1f} mm ({plane_name})",
                    }
                )

            elif ftype == "hole_wizard":
                if current_part is None:
                    raise ValueError("Cần tạo khối 3D trước khi khoan lỗ ISO")
                ts = str(feat.get("thread_size", "M3"))
                fit = str(feat.get("hole_fit", "clearance_normal"))
                face_dir = str(feat.get("face", "top")).lower().strip()
                through_all = bool(feat.get("through_all", True))
                depth = max(1.0, float(feat.get("depth_mm", 6.0)))
                raw_pts = feat.get("points") or [[0.0, 0.0]]
                pts = [(float(p[0]), float(p[1])) for p in raw_pts if len(p) >= 2]
                if not pts:
                    raise ValueError("Chưa có tọa độ tâm lỗ để khoan")

                hspec = resolve_hole_spec(
                    thread_size=ts,
                    hole_fit=fit,
                    material=material,
                    process=process,
                    apply_tolerance=apply_tolerance,
                    kerf_mm=kerf_mm,
                )
                bbox = current_part.bounding_box()
                hole_r = hspec["final_hole_d_mm"] / 2.0

                with bd.BuildPart() as drill_builder:
                    if face_dir == "front":
                        # Drill from -Y into +Y; pts are (x, z)
                        y_min, y_max = float(bbox.min.Y), float(bbox.max.Y)
                        span = max(1.0, y_max - y_min)
                        d_len = (span + 2.0) if through_all else min(depth, span + 2.0)
                        for px, pz in pts:
                            with bd.Locations(bd.Location((px, y_min - 0.5 + d_len / 2.0, pz), (90, 0, 0))):
                                bd.Cylinder(radius=hole_r, height=d_len + 1.0)
                    elif face_dir == "right":
                        # Drill from +X into -X; pts are (y, z)
                        x_min, x_max = float(bbox.min.X), float(bbox.max.X)
                        span = max(1.0, x_max - x_min)
                        d_len = (span + 2.0) if through_all else min(depth, span + 2.0)
                        for py, pz in pts:
                            with bd.Locations(bd.Location((x_max + 0.5 - d_len / 2.0, py, pz), (0, 90, 0))):
                                bd.Cylinder(radius=hole_r, height=d_len + 1.0)
                    else:
                        # Top face (+Z downward); pts are (x, y)
                        top_z, bot_z = float(bbox.max.Z), float(bbox.min.Z)
                        part_h = max(1.0, top_z - bot_z)
                        drill_depth = (part_h + 2.0) if through_all else min(depth, part_h + 2.0)
                        for px, py in pts:
                            with bd.Locations((px, py, top_z + 0.5 - drill_depth / 2.0)):
                                bd.Cylinder(radius=hole_r, height=drill_depth + 1.0)
                            if hspec.get("counterbore_d_mm") and hspec.get("counterbore_depth_mm"):
                                cb_r = float(hspec["counterbore_d_mm"]) / 2.0
                                cb_d = float(hspec["counterbore_depth_mm"])
                                if cb_d < part_h - 0.4:
                                    with bd.Locations((px, py, top_z + 0.2 - cb_d / 2.0)):
                                        bd.Cylinder(radius=cb_r, height=cb_d + 0.4)
                            elif hspec.get("countersink_d_mm"):
                                cs_r = float(hspec["countersink_d_mm"]) / 2.0
                                cs_h = max(0.5, cs_r - hole_r)
                                if cs_h < part_h:
                                    with bd.Locations((px, py, top_z - cs_h / 2.0)):
                                        bd.Cone(bottom_radius=hole_r, top_radius=cs_r, height=cs_h)

                current_part = current_part - drill_builder.part
                if face_dir == "top":
                    top_z, bot_z = float(bbox.max.Z), float(bbox.min.Z)
                    part_h = max(1.0, top_z - bot_z)
                    for px, py in pts:
                        all_iso_holes.append(
                            {
                                "pos_mm": [round(px, 3), round(py, 3), round((top_z + bot_z) / 2.0, 3)],
                                "normal": [0, 0, 1],
                                "diameter_mm": hspec["final_hole_d_mm"],
                                "thickness_mm": part_h if through_all else depth,
                                "hole_spec": hspec,
                            }
                        )

                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Khoan {len(pts)} lỗ {ts} (D={hspec['final_hole_d_mm']:.2f} mm, mặt {face_dir})",
                    }
                )

            elif ftype == "fillet":
                if current_part is None:
                    raise ValueError("Cần tạo khối 3D trước khi bo tròn cạnh")
                radius = max(0.2, float(feat.get("radius_mm", 2.0)))
                edge_sel = str(feat.get("edges", "vertical")).lower()
                edges = current_part.edges()
                if edge_sel == "vertical":
                    target_edges = edges.filter_by(bd.Axis.Z)
                elif edge_sel == "top":
                    max_z = float(current_part.bounding_box().max.Z)
                    target_edges = edges.filter_by(lambda e: abs(float(e.center().Z) - max_z) < 0.2)
                elif edge_sel == "bottom":
                    min_z = float(current_part.bounding_box().min.Z)
                    target_edges = edges.filter_by(lambda e: abs(float(e.center().Z) - min_z) < 0.2)
                else:
                    target_edges = edges

                if not target_edges:
                    raise ValueError("Không tìm thấy nhóm cạnh phù hợp để bo tròn")
                try:
                    current_part = bd.fillet(target_edges, radius=radius)
                except Exception as exc:
                    raise ValueError(
                        f"Bán kính bo R={radius:.1f} mm quá lớn so với cạnh/độ dày khối — hãy giảm R nhỏ hơn."
                    ) from exc
                feature_log.append(
                    {"id": fid, "type": ftype, "status": "OK", "message": f"Bo tròn R{radius:.1f} ({edge_sel})"}
                )

            elif ftype == "chamfer":
                if current_part is None:
                    raise ValueError("Cần tạo khối 3D trước khi vát mép")
                dist = max(0.2, float(feat.get("distance_mm", 1.0)))
                edge_sel = str(feat.get("edges", "top")).lower()
                edges = current_part.edges()
                if edge_sel == "vertical":
                    target_edges = edges.filter_by(bd.Axis.Z)
                elif edge_sel == "top":
                    max_z = float(current_part.bounding_box().max.Z)
                    target_edges = edges.filter_by(lambda e: abs(float(e.center().Z) - max_z) < 0.2)
                else:
                    min_z = float(current_part.bounding_box().min.Z)
                    target_edges = edges.filter_by(lambda e: abs(float(e.center().Z) - min_z) < 0.2)

                if not target_edges:
                    raise ValueError("Không tìm thấy nhóm cạnh phù hợp để vát mép")
                try:
                    current_part = bd.chamfer(target_edges, length=dist)
                except Exception as exc:
                    raise ValueError(
                        f"Khoảng vát {dist:.1f} mm quá lớn so với chiều dày — hãy giảm khoảng vát."
                    ) from exc
                feature_log.append(
                    {"id": fid, "type": ftype, "status": "OK", "message": f"Vát mép {dist:.1f} mm ({edge_sel})"}
                )

            elif ftype == "shell":
                if current_part is None:
                    raise ValueError("Cần tạo khối 3D trước khi rút rỗng (Shell)")
                wall_t = max(0.8, float(feat.get("wall_thickness_mm", 2.4)))
                opening = str(feat.get("opening", "top")).lower()
                if opening == "bottom":
                    open_face = current_part.faces().sort_by(bd.Axis.Z)[0]
                elif opening == "front":
                    open_face = current_part.faces().sort_by(bd.Axis.Y)[0]
                elif opening == "right":
                    open_face = current_part.faces().sort_by(bd.Axis.X)[-1]
                else:
                    open_face = current_part.faces().sort_by(bd.Axis.Z)[-1]

                try:
                    current_part = bd.offset(current_part, amount=-wall_t, openings=open_face)
                except Exception as exc:
                    raise ValueError(
                        f"Không thể rút rỗng thành {wall_t:.1f} mm (thành quá dày so với khối)."
                    ) from exc
                primary_thickness = wall_t
                feature_log.append(
                    {"id": fid, "type": ftype, "status": "OK", "message": f"Rút rỗng thành {wall_t:.1f} mm (mở {opening})"}
                )

            elif ftype == "mirror":
                if current_part is None:
                    raise ValueError("Cần tạo khối 3D trước khi đối xứng")
                plane_name = str(feat.get("plane", "XZ")).upper()
                if plane_name == "YZ":
                    m_plane = bd.Plane.YZ
                elif plane_name == "XY":
                    m_plane = bd.Plane.XY
                else:
                    m_plane = bd.Plane.XZ
                mirrored = bd.mirror(current_part, about=m_plane)
                current_part = current_part + mirrored
                feature_log.append(
                    {"id": fid, "type": ftype, "status": "OK", "message": f"Đối xứng qua mặt {plane_name}"}
                )

            else:
                feature_log.append(
                    {"id": fid, "type": ftype, "status": "WARN", "message": f"Chưa hỗ trợ lệnh: {ftype}"}
                )
        except Exception as exc:
            feature_log.append(
                {"id": fid, "type": ftype, "status": "ERROR", "message": str(exc)}
            )

    return current_part, all_iso_holes, primary_thickness, feature_log
