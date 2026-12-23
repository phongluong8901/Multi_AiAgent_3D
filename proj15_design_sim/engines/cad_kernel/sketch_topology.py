"""OpenCascade Planar Topology, Arrangement, Power-Trim, Extend & Face Projection Engine.

Uses `OCP.BOPAlgo.BOPAlgo_Splitter` directly for ~10-20 ms exact intersection splitting
and minimal closed planar region detection (SolidWorks Shaded Sketch Contours /
AutoCAD Power-Trim & Extend / Convert Entities).
"""

from __future__ import annotations

import math
import uuid
from typing import Any

import build123d as bd
from OCP.BOPAlgo import BOPAlgo_Splitter

from .sketch_boolean import _combine_faces_shape, _faces_to_sketch_entities, _safe_fuse, _shape_faces, _wire_to_points


def _get_line_endpoints(ent: dict[str, Any]) -> tuple[tuple[float, float], tuple[float, float]] | None:
    if ent.get("points") and len(ent["points"]) >= 2:
        p0, p1 = ent["points"][0], ent["points"][1]
        return (float(p0[0]), float(p0[1])), (float(p1[0]), float(p1[1]))
    if ent.get("x2") is not None and ent.get("y2") is not None:
        return (float(ent.get("x", 0.0)), float(ent.get("y", 0.0))), (float(ent["x2"]), float(ent["y2"]))
    return None


def _get_arc_points(ent: dict[str, Any]) -> tuple[tuple[float, float], tuple[float, float], tuple[float, float]] | None:
    if ent.get("points") and len(ent["points"]) >= 3:
        p0, pm, p2 = ent["points"][0], ent["points"][1], ent["points"][2]
        return (float(p0[0]), float(p0[1])), (float(pm[0]), float(pm[1])), (float(p2[0]), float(p2[1]))
    if (
        ent.get("xm") is not None
        and ent.get("ym") is not None
        and ent.get("x2") is not None
        and ent.get("y2") is not None
    ):
        return (
            (float(ent.get("x", 0.0)), float(ent.get("y", 0.0))),
            (float(ent["xm"]), float(ent["ym"])),
            (float(ent["x2"]), float(ent["y2"])),
        )
    return None


def _entity_to_edges(
    ent: dict[str, Any],
    material: dict[str, Any],
    process: str,
    apply_tolerance: bool,
    kerf_mm: float,
    include_construction: bool = False,
) -> list[bd.Edge]:
    if not include_construction and ent.get("construction"):
        return []
    etype = str(ent.get("type", "")).lower().strip()
    if etype == "line":
        pts = _get_line_endpoints(ent)
        if not pts:
            return []
        p0, p1 = pts
        if math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 0.05:
            return []
        try:
            return [bd.Edge.make_line((p0[0], p0[1], 0.0), (p1[0], p1[1], 0.0))]
        except Exception:
            return []

    if etype == "arc":
        pts = _get_arc_points(ent)
        if not pts:
            return []
        p0, pm, p2 = pts
        if math.hypot(p2[0] - p0[0], p2[1] - p0[1]) < 0.05:
            return []
        try:
            return [
                bd.Edge.make_three_point_arc(
                    (p0[0], p0[1], 0.0),
                    (pm[0], pm[1], 0.0),
                    (p2[0], p2[1], 0.0),
                )
            ]
        except Exception:
            # Fallback to straight segment when 3 points are collinear
            try:
                return [bd.Edge.make_line((p0[0], p0[1], 0.0), (p2[0], p2[1], 0.0))]
            except Exception:
                return []

    # Closed shapes via _build_sketch_face (local import avoids circular import)
    from .feature_engine import _build_sketch_face

    cloned = {**ent, "op": "add"}
    try:
        sk, _ = _build_sketch_face(
            [cloned],
            plane=bd.Plane.XY,
            operation_filter=None,
            material=material,
            process=process,
            apply_tolerance=apply_tolerance,
            kerf_mm=kerf_mm,
        )
        if sk is None:
            return []
        out_edges: list[bd.Edge] = []
        for e in sk.edges():
            try:
                if float(e.length) > 0.05:
                    out_edges.append(e)
            except Exception:
                continue
        return out_edges
    except Exception:
        return []


def _sample_edge_points(edge: bd.Edge, max_seg_mm: float = 1.8) -> list[list[float]]:
    try:
        elen = float(edge.length)
    except Exception:
        return []
    if elen < 0.02:
        return []
    try:
        is_line = edge.geom_type == bd.GeomType.LINE
    except Exception:
        is_line = False
    n = 2 if is_line else max(8, min(48, int(math.ceil(elen / max(0.5, max_seg_mm))) + 1))
    pts: list[list[float]] = []
    for i in range(n):
        t = i / max(1, n - 1)
        try:
            p = edge.position_at(t)
            pts.append([round(float(p.X), 3), round(float(p.Y), 3)])
        except Exception:
            continue
    return pts


def _point_to_segment_dist(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
    dx = x2 - x1
    dy = y2 - y1
    l2 = dx * dx + dy * dy
    if l2 < 1e-9:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / l2))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def _point_to_polyline_dist(px: float, py: float, pts: list[list[float]]) -> float:
    if len(pts) < 2:
        return float("inf")
    best = float("inf")
    for i in range(len(pts) - 1):
        d = _point_to_segment_dist(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])
        if d < best:
            best = d
    return best


def _split_edges_exact(all_edges: list[bd.Edge]) -> tuple[list[bd.Edge], Any]:
    """Split all 2D edges at every mutual intersection via OCP BOPAlgo_Splitter."""
    valid = [e for e in all_edges if e is not None]
    if not valid:
        return [], None
    if len(valid) == 1:
        return valid, valid[0]
    splitter = BOPAlgo_Splitter()
    for e in valid:
        splitter.AddArgument(e.wrapped)
    splitter.Perform()
    split_shape = bd.Shape.cast(splitter.Shape())
    raw_edges = list(split_shape.edges())
    clean: list[bd.Edge] = []
    for se in raw_edges:
        try:
            if float(se.length) > 0.05:
                clean.append(se)
        except Exception:
            continue
    return clean, split_shape


def _extract_closed_regions(split_edges: list[bd.Edge], split_shape: Any) -> list[bd.Face]:
    """Extract all minimal interior closed planar faces from split edges."""
    if not split_edges or split_shape is None:
        return []
    try:
        bb = split_shape.bounding_box()
        sx = float(bb.size.X)
        sy = float(bb.size.Y)
        if sx < 0.2 and sy < 0.2:
            return []
        pad = 20.0
        cx = float(bb.center().X)
        cy = float(bb.center().Y)
        big_face = bd.Face.make_rect(
            max(1.0, sx) + pad * 2.0,
            max(1.0, sy) + pad * 2.0,
            bd.Plane.XY.move(bd.Location((cx, cy, 0.0))),
        )
        fsplit = BOPAlgo_Splitter()
        fsplit.AddArgument(big_face.wrapped)
        for se in split_edges:
            fsplit.AddTool(se.wrapped)
        fsplit.Perform()
        all_faces = list(bd.Shape.cast(fsplit.Shape()).faces())
        bminx, bmaxx = float(bb.min.X) - pad * 0.5, float(bb.max.X) + pad * 0.5
        bminy, bmaxy = float(bb.min.Y) - pad * 0.5, float(bb.max.Y) + pad * 0.5
        regions: list[bd.Face] = []
        for f in all_faces:
            try:
                if float(f.area) <= 0.25:
                    continue
                fb = f.bounding_box()
                if (
                    float(fb.min.X) < bminx
                    or float(fb.max.X) > bmaxx
                    or float(fb.min.Y) < bminy
                    or float(fb.max.Y) > bmaxy
                ):
                    continue
                regions.append(f)
            except Exception:
                continue
        regions.sort(key=lambda f: float(f.area), reverse=True)
        return regions
    except Exception:
        return []


def analyze_sketch_topology(
    entities: list[dict[str, Any]],
    material: dict[str, Any] | None = None,
    process: str = "3d_print_fdm",
    apply_tolerance: bool = True,
    kerf_mm: float = 0.15,
) -> dict[str, Any]:
    """Compute exact intersections, atomic split segments, and closed shaded regions."""
    if not entities:
        return {"ok": True, "intersections": [], "segments": [], "regions": []}

    mat = material or {"density_g_cm3": 1.24, "tolerance_offset_mm": 0.0}
    all_edges: list[bd.Edge] = []
    for ent in entities:
        if ent.get("construction"):
            continue
        # Skip iso_hole from region-splitting web unless it's an actual circle contour
        if str(ent.get("type", "")).lower() == "iso_hole":
            continue
        all_edges.extend(
            _entity_to_edges(ent, mat, process, apply_tolerance, kerf_mm, include_construction=False)
        )

    if not all_edges:
        return {"ok": True, "intersections": [], "segments": [], "regions": []}

    try:
        split_edges, split_shape = _split_edges_exact(all_edges)
    except Exception:
        return {"ok": True, "intersections": [], "segments": [], "regions": []}

    # Detect exact intersections via endpoint valence (>= 3 incident split edges)
    valence: dict[tuple[int, int], list[tuple[float, float]]] = {}
    segments: list[dict[str, Any]] = []
    for idx, se in enumerate(split_edges):
        try:
            elen = float(se.length)
            if elen <= 0.08:
                continue
            pts = _sample_edge_points(se)
            if len(pts) < 2:
                continue
            mid_v = se.position_at(0.5)
            gtype = str(se.geom_type).split(".")[-1]
            segments.append(
                {
                    "id": f"seg_{idx}",
                    "points": pts,
                    "midpoint": [round(float(mid_v.X), 3), round(float(mid_v.Y), 3)],
                    "length_mm": round(elen, 3),
                    "geom_type": gtype,
                }
            )
            p_start = se.position_at(0.0)
            p_end = se.position_at(1.0)
            is_closed = math.hypot(float(p_end.X - p_start.X), float(p_end.Y - p_start.Y)) < 0.05
            if not is_closed:
                for p in (p_start, p_end):
                    key = (int(round(float(p.X) / 0.05)), int(round(float(p.Y) / 0.05)))
                    valence.setdefault(key, []).append((float(p.X), float(p.Y)))
        except Exception:
            continue

    intersections: list[list[float]] = []
    for _key, coords in valence.items():
        if len(coords) >= 3:
            ax = sum(c[0] for c in coords) / len(coords)
            ay = sum(c[1] for c in coords) / len(coords)
            intersections.append([round(ax, 3), round(ay, 3)])

    region_faces = _extract_closed_regions(split_edges, split_shape)
    regions: list[dict[str, Any]] = []
    for r_idx, rf in enumerate(region_faces):
        try:
            outer_pts = _wire_to_points(rf.outer_wire())
            if len(outer_pts) < 3:
                continue
            hole_pts = []
            for iw in rf.inner_wires():
                hp = _wire_to_points(iw)
                if len(hp) >= 3:
                    hole_pts.append(hp)
            c = rf.center()
            regions.append(
                {
                    "id": f"reg_{r_idx}",
                    "area_mm2": round(float(rf.area), 2),
                    "centroid": [round(float(c.X), 3), round(float(c.Y), 3)],
                    "outer_points": outer_pts,
                    "hole_points": hole_pts,
                }
            )
        except Exception:
            continue

    return {
        "ok": True,
        "intersections": intersections,
        "segments": segments,
        "regions": regions,
    }


def extract_faces_from_mixed_entities(
    entities: list[dict[str, Any]],
    plane: bd.Plane,
    material: dict[str, Any],
    process: str,
    apply_tolerance: bool,
    kerf_mm: float,
) -> tuple[bd.Sketch | None, list[dict[str, Any]]]:
    """Convert mixed open (line/arc) + closed 2D entities into an extrudable build123d Sketch."""
    from .standards import resolve_hole_spec

    iso_holes: list[dict[str, Any]] = []
    contour_edges: list[bd.Edge] = []
    cut_shapes: list[Any] = []

    for ent in entities:
        if ent.get("construction"):
            continue
        etype = str(ent.get("type", "")).lower().strip()
        if etype == "iso_hole":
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
            with bd.BuildSketch(bd.Plane.XY) as hsk:
                with bd.Locations((cx, cy, 0.0)):
                    bd.Circle(radius=r)
            cut_shapes.extend(_shape_faces(hsk.sketch))
            iso_holes.append(
                {
                    "pos_mm": [round(cx, 3), round(cy, 3), 0.0],
                    "normal": [0, 0, 1],
                    "diameter_mm": hspec["final_hole_d_mm"],
                    "hole_spec": hspec,
                }
            )
            continue

        if ent.get("op", "add") == "cut" and etype not in ("line", "arc"):
            from .feature_engine import _build_sketch_face

            try:
                csk, _ = _build_sketch_face(
                    [{**ent, "op": "add"}],
                    plane=bd.Plane.XY,
                    operation_filter=None,
                    material=material,
                    process=process,
                    apply_tolerance=apply_tolerance,
                    kerf_mm=kerf_mm,
                )
                if csk is not None:
                    cut_shapes.extend(_shape_faces(csk))
            except Exception:
                pass
            continue

        contour_edges.extend(
            _entity_to_edges(ent, material, process, apply_tolerance, kerf_mm, include_construction=False)
        )

    if not contour_edges:
        return None, iso_holes

    split_edges, split_shape = _split_edges_exact(contour_edges)
    regions = _extract_closed_regions(split_edges, split_shape)
    if not regions:
        return None, iso_holes

    combined: Any = _combine_faces_shape(regions)
    for cf in cut_shapes:
        if combined is None:
            break
        try:
            combined = combined - cf
        except Exception:
            pass

    final_faces = _shape_faces(combined)
    if not final_faces:
        return None, iso_holes

    with bd.BuildSketch(plane) as sk:
        for face in final_faces:
            try:
                ow_pts = _wire_to_points(face.outer_wire())
                if len(ow_pts) >= 3:
                    bd.Polygon(*[(p[0], p[1]) for p in ow_pts], align=None, mode=bd.Mode.ADD)
                for iw in face.inner_wires():
                    iw_pts = _wire_to_points(iw)
                    if len(iw_pts) >= 3:
                        bd.Polygon(*[(p[0], p[1]) for p in iw_pts], align=None, mode=bd.Mode.SUBTRACT)
            except Exception:
                continue

    return sk.sketch, iso_holes


def _edge_to_sketch_entities(edge: bd.Edge, id_prefix: str) -> list[dict[str, Any]]:
    try:
        elen = float(edge.length)
        if elen <= 0.08:
            return []
        gtype = edge.geom_type
        p0 = edge.position_at(0.0)
        p1 = edge.position_at(1.0)
        is_closed = math.hypot(float(p1.X - p0.X), float(p1.Y - p0.Y)) < 0.05

        if gtype == bd.GeomType.LINE:
            return [
                {
                    "id": id_prefix,
                    "type": "line",
                    "op": "add",
                    "x": round(float(p0.X), 3),
                    "y": round(float(p0.Y), 3),
                    "x2": round(float(p1.X), 3),
                    "y2": round(float(p1.Y), 3),
                }
            ]

        if gtype == bd.GeomType.CIRCLE:
            if is_closed:
                c = edge.arc_center
                return [
                    {
                        "id": id_prefix,
                        "type": "circle",
                        "op": "add",
                        "x": round(float(c.X), 3),
                        "y": round(float(c.Y), 3),
                        "radius": round(float(edge.radius), 3),
                    }
                ]
            pm = edge.position_at(0.5)
            return [
                {
                    "id": id_prefix,
                    "type": "arc",
                    "op": "add",
                    "x": round(float(p0.X), 3),
                    "y": round(float(p0.Y), 3),
                    "xm": round(float(pm.X), 3),
                    "ym": round(float(pm.Y), 3),
                    "x2": round(float(p1.X), 3),
                    "y2": round(float(p1.Y), 3),
                }
            ]

        # General curve (ellipse / bspline / bezier): chain clean 3-pt arcs or short line segments
        pts = _sample_edge_points(edge, max_seg_mm=2.5)
        out: list[dict[str, Any]] = []
        for i in range(len(pts) - 1):
            out.append(
                {
                    "id": f"{id_prefix}_{i}",
                    "type": "line",
                    "op": "add",
                    "x": pts[i][0],
                    "y": pts[i][1],
                    "x2": pts[i + 1][0],
                    "y2": pts[i + 1][1],
                }
            )
        return out
    except Exception:
        return []


def trim_segment_at_point(
    entities: list[dict[str, Any]],
    click_point: list[float],
    tol_mm: float = 6.0,
    material: dict[str, Any] | None = None,
    process: str = "3d_print_fdm",
    apply_tolerance: bool = True,
    kerf_mm: float = 0.15,
) -> dict[str, Any]:
    """AutoCAD Power-Trim: delete ONLY the atomic split edge nearest to click_point."""
    if not entities:
        return {"ok": False, "entities": entities, "message": "Chưa có hình để cắt giao (Trim)."}
    if not click_point or len(click_point) < 2:
        raise ValueError("trim_segment_at_point cần click_point=[x, y].")

    mat = material or {"density_g_cm3": 1.24, "tolerance_offset_mm": 0.0}
    cx, cy = float(click_point[0]), float(click_point[1])

    preserved = [e for e in entities if e.get("construction") or str(e.get("type", "")).lower() == "iso_hole"]
    active = [e for e in entities if not e.get("construction") and str(e.get("type", "")).lower() != "iso_hole"]

    all_edges: list[bd.Edge] = []
    for ent in active:
        all_edges.extend(
            _entity_to_edges(ent, mat, process, apply_tolerance, kerf_mm, include_construction=False)
        )

    if not all_edges:
        return {"ok": False, "entities": entities, "message": "Không tìm thấy nét biên dạng để cắt."}

    split_edges, _ = _split_edges_exact(all_edges)
    best_idx = -1
    best_dist = float("inf")
    for idx, se in enumerate(split_edges):
        pts = _sample_edge_points(se)
        d = _point_to_polyline_dist(cx, cy, pts)
        if d < best_dist:
            best_dist = d
            best_idx = idx

    if best_idx < 0 or best_dist > tol_mm:
        # Fallback: clicking inside an overlapping region removes that exact face region
        from .sketch_boolean import run_sketch_boolean

        return run_sketch_boolean(
            entities=entities,
            operation="trim_region",
            click_point=click_point,
            material=mat,
            process=process,
            apply_tolerance=apply_tolerance,
            kerf_mm=kerf_mm,
        )

    trimmed_len = round(float(split_edges[best_idx].length), 3)
    tag = uuid.uuid4().hex[:5]
    next_entities: list[dict[str, Any]] = list(preserved)
    for idx, se in enumerate(split_edges):
        if idx == best_idx:
            continue
        next_entities.extend(_edge_to_sketch_entities(se, f"tr_{tag}_{idx}"))

    return {
        "ok": True,
        "entities": next_entities,
        "trimmed_length_mm": trimmed_len,
        "remaining_segments": max(0, len(split_edges) - 1),
        "message": f"Đã cắt bỏ đoạn giao dài {trimmed_len:.2f} mm (Power Trim).",
    }


def extend_line_at_point(
    entities: list[dict[str, Any]],
    click_point: list[float],
    tol_mm: float = 15.0,
    material: dict[str, Any] | None = None,
    process: str = "3d_print_fdm",
    apply_tolerance: bool = True,
    kerf_mm: float = 0.15,
) -> dict[str, Any]:
    """AutoCAD Extend: shoot a ray from the nearest open line endpoint to the first intersecting edge."""
    if not entities or not click_point or len(click_point) < 2:
        return {"ok": False, "entities": entities, "message": "Hãy nhấp gần đầu mút của đoạn thẳng cần kéo dài."}

    mat = material or {"density_g_cm3": 1.24, "tolerance_offset_mm": 0.0}
    cx, cy = float(click_point[0]), float(click_point[1])

    best_ent_idx = -1
    best_end_kind = "end"
    best_dist = float("inf")
    best_pts: tuple[tuple[float, float], tuple[float, float]] | None = None

    for idx, ent in enumerate(entities):
        if str(ent.get("type", "")).lower() != "line":
            continue
        pts = _get_line_endpoints(ent)
        if not pts:
            continue
        d0 = math.hypot(cx - pts[0][0], cy - pts[0][1])
        d1 = math.hypot(cx - pts[1][0], cy - pts[1][1])
        if d0 < best_dist:
            best_dist, best_ent_idx, best_end_kind, best_pts = d0, idx, "start", pts
        if d1 < best_dist:
            best_dist, best_ent_idx, best_end_kind, best_pts = d1, idx, "end", pts

    if best_ent_idx < 0 or best_pts is None or best_dist > tol_mm:
        return {
            "ok": False,
            "entities": entities,
            "message": f"Không tìm thấy đầu mút đoạn thẳng nào trong phạm vi {tol_mm:.0f} mm.",
        }

    p0, p1 = best_pts
    if best_end_kind == "start":
        anchor, moving = p1, p0
    else:
        anchor, moving = p0, p1

    vx = moving[0] - anchor[0]
    vy = moving[1] - anchor[1]
    vlen = math.hypot(vx, vy)
    if vlen < 1e-4:
        return {"ok": False, "entities": entities, "message": "Đoạn thẳng quá ngắn để kéo dài."}
    ux, uy = vx / vlen, vy / vlen
    far = (moving[0] + ux * 2000.0, moving[1] + uy * 2000.0)
    ray = bd.Edge.make_line((moving[0], moving[1], 0.0), (far[0], far[1], 0.0))

    other_edges: list[bd.Edge] = []
    for idx, ent in enumerate(entities):
        if idx == best_ent_idx:
            continue
        other_edges.extend(
            _entity_to_edges(ent, mat, process, apply_tolerance, kerf_mm, include_construction=True)
        )

    if not other_edges:
        return {"ok": False, "entities": entities, "message": "Không có đường biên đích để kéo dài tới."}

    splitter = BOPAlgo_Splitter()
    splitter.AddArgument(ray.wrapped)
    for oe in other_edges:
        splitter.AddTool(oe.wrapped)
    splitter.Perform()
    split_ray_edges = list(bd.Shape.cast(splitter.Shape()).edges())

    best_hit: tuple[float, float] | None = None
    best_t = float("inf")
    for sre in split_ray_edges:
        for t_end in (0.0, 1.0):
            try:
                p = sre.position_at(t_end)
                proj = (float(p.X) - moving[0]) * ux + (float(p.Y) - moving[1]) * uy
                if proj > 0.1 and proj < 1995.0 and proj < best_t:
                    best_t = proj
                    best_hit = (round(float(p.X), 3), round(float(p.Y), 3))
            except Exception:
                continue

    if best_hit is None:
        return {
            "ok": False,
            "entities": entities,
            "message": "Tia kéo dài không cắt đường biên nào phía trước.",
        }

    out = [dict(e) for e in entities]
    target = out[best_ent_idx]
    if best_end_kind == "start":
        target["x"], target["y"] = best_hit[0], best_hit[1]
        target["x2"], target["y2"] = round(p1[0], 3), round(p1[1], 3)
    else:
        target["x"], target["y"] = round(p0[0], 3), round(p0[1], 3)
        target["x2"], target["y2"] = best_hit[0], best_hit[1]
    target.pop("points", None)

    return {
        "ok": True,
        "entities": out,
        "extended_by_mm": round(best_t, 3),
        "new_point": list(best_hit),
        "message": f"Đã kéo dài nét thêm {best_t:.2f} mm tới giao điểm ({best_hit[0]}, {best_hit[1]}).",
    }


def apply_sketch_regions(
    entities: list[dict[str, Any]],
    region_ids: list[str],
    mode: str = "keep",
    material: dict[str, Any] | None = None,
    process: str = "3d_print_fdm",
    apply_tolerance: bool = True,
    kerf_mm: float = 0.15,
) -> dict[str, Any]:
    """Keep or delete selected closed planar regions (Shaded Sketch Contours)."""
    mat = material or {"density_g_cm3": 1.24, "tolerance_offset_mm": 0.0}
    preserved = [e for e in entities if e.get("construction") or str(e.get("type", "")).lower() == "iso_hole"]
    active = [e for e in entities if not e.get("construction") and str(e.get("type", "")).lower() != "iso_hole"]

    all_edges: list[bd.Edge] = []
    for ent in active:
        all_edges.extend(
            _entity_to_edges(ent, mat, process, apply_tolerance, kerf_mm, include_construction=False)
        )
    split_edges, split_shape = _split_edges_exact(all_edges)
    region_faces = _extract_closed_regions(split_edges, split_shape)
    if not region_faces:
        return {"ok": False, "entities": entities, "message": "Không tìm thấy vùng kín nào để áp dụng."}

    sel_idx = set()
    for rid in region_ids:
        if isinstance(rid, str) and rid.startswith("reg_"):
            try:
                sel_idx.add(int(rid.split("_", 1)[1]))
            except Exception:
                pass

    chosen = [
        f
        for i, f in enumerate(region_faces)
        if (i in sel_idx if mode == "keep" else i not in sel_idx)
    ]
    if not chosen:
        return {"ok": False, "entities": entities, "message": "Kết quả sau khi chọn/xóa vùng bị rỗng."}

    acc: Any = chosen[0]
    for f in chosen[1:]:
        acc = _safe_fuse(acc, f)
    final_faces = _shape_faces(acc)
    tag = uuid.uuid4().hex[:5]
    new_ents = _faces_to_sketch_entities(final_faces, id_prefix=f"reg_{tag}")
    verb = "giữ" if mode == "keep" else "xóa"
    return {
        "ok": True,
        "entities": preserved + new_ents,
        "region_count": len(final_faces),
        "message": f"Đã {verb} {len(sel_idx)} vùng kín -> còn {len(new_ents)} biên dạng sạch.",
    }


def project_face_to_sketch(
    shape: Any,
    face_id: int,
    origin: list[float],
    normal: list[float],
) -> dict[str, Any]:
    """SolidWorks Convert Entities: project a 3D B-Rep face's outer & inner loops to local 2D UV sketch."""
    from .feature_engine import _compute_plane_basis

    faces = list(shape.faces())
    if not faces or face_id < 0 or face_id >= len(faces):
        raise ValueError(f"Face ID #{face_id} không tồn tại (mô hình có {len(faces)} mặt).")

    face = faces[face_id]
    x_dir, z_dir = _compute_plane_basis((float(normal[0]), float(normal[1]), float(normal[2])))
    # y_dir = cross(z_dir, x_dir)
    y_dir = (
        z_dir[1] * x_dir[2] - z_dir[2] * x_dir[1],
        z_dir[2] * x_dir[0] - z_dir[0] * x_dir[2],
        z_dir[0] * x_dir[1] - z_dir[1] * x_dir[0],
    )
    ox, oy, oz = float(origin[0]), float(origin[1]), float(origin[2])

    def _wire_to_uv(wire: bd.Wire) -> list[list[float]]:
        try:
            edges = list(wire.ordered_edges())
        except Exception:
            edges = list(wire.edges())
        pts: list[list[float]] = []
        for edge in edges:
            try:
                is_line = edge.geom_type == bd.GeomType.LINE
                n_s = 2 if is_line else max(10, min(48, int(math.ceil(float(edge.length) / 1.8)) + 1))
            except Exception:
                n_s = 8
            for i in range(n_s):
                t = i / max(1, n_s - 1)
                try:
                    p = edge.position_at(t)
                    dx, dy, dz = float(p.X) - ox, float(p.Y) - oy, float(p.Z) - oz
                    u = round(dx * x_dir[0] + dy * x_dir[1] + dz * x_dir[2], 3)
                    v = round(dx * y_dir[0] + dy * y_dir[1] + dz * y_dir[2], 3)
                    if not pts or math.hypot(u - pts[-1][0], v - pts[-1][1]) > 0.08:
                        pts.append([u, v])
                except Exception:
                    continue
        if len(pts) >= 2 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) <= 0.12:
            pts.pop()
        return pts

    tag = uuid.uuid4().hex[:5]
    entities: list[dict[str, Any]] = []
    outer_uv = _wire_to_uv(face.outer_wire())
    if len(outer_uv) >= 3:
        entities.append(
            {
                "id": f"conv_{tag}_out",
                "type": "polygon",
                "op": "add",
                "points": outer_uv,
            }
        )
    for h_idx, iw in enumerate(face.inner_wires()):
        hole_uv = _wire_to_uv(iw)
        if len(hole_uv) >= 3:
            entities.append(
                {
                    "id": f"conv_{tag}_in_{h_idx}",
                    "type": "polygon",
                    "op": "cut",
                    "points": hole_uv,
                }
            )

    return {
        "ok": True,
        "entities": entities,
        "message": f"Đã chiếu {len(entities)} biên dạng từ Mặt #{face_id} (Convert Entities).",
    }
