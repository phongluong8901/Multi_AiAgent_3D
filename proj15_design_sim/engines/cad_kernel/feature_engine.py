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


def _compute_plane_basis(normal: tuple[float, float, float]) -> tuple[tuple[float, float, float], tuple[float, float, float]]:
    """Deterministic Right-Handed (x_dir, z_dir) basis matching WorkPlaneVisual in CadViewport.tsx 1:1."""
    nx, ny, nz = normal
    nlen = math.hypot(nx, ny, nz)
    if nlen <= 1e-9:
        return (1.0, 0.0, 0.0), (0.0, 0.0, 1.0)
    nx, ny, nz = nx / nlen, ny / nlen, nz / nlen
    # Reference Up vector: +Z for side/angled faces (so V points UP!), +Y for top/bottom faces (so U is +X/-X!)
    ux_ref, uy_ref, uz_ref = (0.0, 0.0, 1.0) if abs(nz) < 0.95 else (0.0, 1.0, 0.0)
    # x_dir = normalize(cross(ref_up, n))
    xx = uy_ref * nz - uz_ref * ny
    xy = uz_ref * nx - ux_ref * nz
    xz = ux_ref * ny - uy_ref * nx
    xlen = math.hypot(xx, xy, xz)
    if xlen <= 1e-9:
        return (1.0, 0.0, 0.0), (nx, ny, nz)
    return (xx / xlen, xy / xlen, xz / xlen), (nx, ny, nz)


def _resolve_plane(
    plane_name: str,
    offset_mm: float = 0.0,
    custom_origin: list[float] | None = None,
    custom_normal: list[float] | None = None,
) -> bd.Plane:
    p = (plane_name or "XY").upper().strip()
    if p == "CUSTOM" and custom_origin and custom_normal and len(custom_origin) >= 3 and len(custom_normal) >= 3:
        x_dir, z_dir = _compute_plane_basis((float(custom_normal[0]), float(custom_normal[1]), float(custom_normal[2])))
        ox = float(custom_origin[0]) + z_dir[0] * offset_mm
        oy = float(custom_origin[1]) + z_dir[1] * offset_mm
        oz = float(custom_origin[2]) + z_dir[2] * offset_mm
        return bd.Plane(origin=(ox, oy, oz), x_dir=x_dir, z_dir=z_dir)
    if p == "XZ":
        return bd.Plane.XZ.offset(offset_mm)
    if p == "YZ":
        return bd.Plane.YZ.offset(offset_mm)
    return bd.Plane.XY.offset(offset_mm)


def _sample_smooth_curve_ribbon(
    raw_pts: list[list[float]],
    thickness_mm: float = 3.0,
) -> list[tuple[float, float]]:
    """Build a closed non-self-intersecting 2D ribbon polygon along an open Catmull-Rom spline."""
    ctrl: list[tuple[float, float]] = []
    for p in raw_pts or []:
        if len(p) >= 2:
            pt = (round(float(p[0]), 3), round(float(p[1]), 3))
            if not ctrl or math.hypot(pt[0] - ctrl[-1][0], pt[1] - ctrl[-1][1]) > 0.25:
                ctrl.append(pt)
    if len(ctrl) < 2:
        return []

    samples: list[tuple[float, float]] = []
    if len(ctrl) == 2:
        n_seg = 8
        for i in range(n_seg + 1):
            t = i / n_seg
            samples.append((
                ctrl[0][0] + (ctrl[1][0] - ctrl[0][0]) * t,
                ctrl[0][1] + (ctrl[1][1] - ctrl[0][1]) * t,
            ))
    else:
        ext = [ctrl[0]] + ctrl + [ctrl[-1]]
        per_seg = max(6, min(16, int(80 / max(1, len(ctrl) - 1))))
        for i in range(len(ctrl) - 1):
            p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
            steps = per_seg if i < len(ctrl) - 2 else per_seg
            for s in range(steps):
                t = s / steps
                t2 = t * t
                t3 = t2 * t
                x = 0.5 * (
                    (2 * p1[0])
                    + (-p0[0] + p2[0]) * t
                    + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                    + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
                )
                y = 0.5 * (
                    (2 * p1[1])
                    + (-p0[1] + p2[1]) * t
                    + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                    + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
                )
                if not samples or math.hypot(x - samples[-1][0], y - samples[-1][1]) > 0.15:
                    samples.append((x, y))
        samples.append(ctrl[-1])

    if len(samples) < 2:
        return []

    half_w = max(0.3, min(20.0, float(thickness_mm) * 0.5))
    normals: list[tuple[float, float]] = []
    for i in range(len(samples)):
        p_prev = samples[max(0, i - 1)]
        p_next = samples[min(len(samples) - 1, i + 1)]
        tx = p_next[0] - p_prev[0]
        ty = p_next[1] - p_prev[1]
        tlen = math.hypot(tx, ty)
        if tlen < 1e-6:
            normals.append((0.0, 1.0))
        else:
            normals.append((-ty / tlen, tx / tlen))

    left = [(samples[i][0] + normals[i][0] * half_w, samples[i][1] + normals[i][1] * half_w) for i in range(len(samples))]
    right = [(samples[i][0] - normals[i][0] * half_w, samples[i][1] - normals[i][1] * half_w) for i in range(len(samples))]

    # Rounded end caps (4 steps each) prevent sharp degenerate ends
    end_cap: list[tuple[float, float]] = []
    ex, ey = samples[-1]
    enx, eny = normals[-1]
    base_a_end = math.atan2(eny, enx)
    for k in range(1, 5):
        a = base_a_end - math.pi * (k / 5.0)
        end_cap.append((ex + math.cos(a) * half_w, ey + math.sin(a) * half_w))

    start_cap: list[tuple[float, float]] = []
    sx, sy = samples[0]
    snx, sny = normals[0]
    base_a_start = math.atan2(-sny, -snx)
    for k in range(1, 5):
        a = base_a_start - math.pi * (k / 5.0)
        start_cap.append((sx + math.cos(a) * half_w, sy + math.sin(a) * half_w))

    return left + end_cap + list(reversed(right)) + start_cap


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
        if not e.get("construction")
        and (operation_filter is None or e.get("op", "add") == operation_filter)
    ]
    if not filtered:
        return None, []

    # Open line / 3-point arc contours -> solve exact closed planar faces via BOPAlgo_Splitter!
    has_open_curves = any(
        str(e.get("type", "")).lower() in ("line", "arc") for e in filtered
    )
    if has_open_curves:
        from .sketch_topology import extract_faces_from_mixed_entities

        return extract_faces_from_mixed_entities(
            filtered,
            plane=plane,
            material=material,
            process=process,
            apply_tolerance=apply_tolerance,
            kerf_mm=kerf_mm,
        )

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
        elif etype == "ellipse":
            cx = float(ent.get("x", 0.0))
            cy = float(ent.get("y", 0.0))
            rx = max(0.8, float(ent.get("rx", ent.get("width", 40.0) / 2.0)))
            ry = max(0.8, float(ent.get("ry", ent.get("height", 26.0) / 2.0)))
            rot = float(ent.get("rotation_deg", 0.0))
            with bd.Locations(bd.Location((cx, cy, 0.0), (0.0, 0.0, rot))):
                bd.Ellipse(x_radius=rx, y_radius=ry, mode=mode)
        elif etype == "spline":
            raw_pts = ent.get("points") or []
            pts: list[tuple[float, float]] = []
            for p in raw_pts:
                if len(p) >= 2:
                    pt = (round(float(p[0]), 3), round(float(p[1]), 3))
                    if not pts or math.hypot(pt[0] - pts[-1][0], pt[1] - pts[-1][1]) > 0.2:
                        pts.append(pt)
            if len(pts) >= 2 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) <= 0.2:
                pts.pop()
            if len(pts) >= 3:
                with bd.BuildLine() as ln:
                    bd.Spline(*pts, periodic=True)
                bd.make_face(ln.edges(), mode=mode)
        elif etype == "curved_wall":
            raw_pts = ent.get("points") or []
            thick = max(0.6, min(40.0, float(ent.get("thickness_mm", 3.0))))
            ribbon = _sample_smooth_curve_ribbon(raw_pts, thickness_mm=thick)
            if len(ribbon) >= 6:
                try:
                    bd.Polygon(*ribbon, align=None, mode=mode)
                except Exception:
                    # Fallback: simplify via offset centerline with clean edges
                    ctrl = [(float(p[0]), float(p[1])) for p in raw_pts if len(p) >= 2]
                    if len(ctrl) >= 2:
                        with bd.BuildLine() as ln:
                            bd.Spline(*ctrl) if len(ctrl) >= 3 else bd.Line(ctrl[0], ctrl[1])
                        bd.make_face(bd.offset(ln.edges(), amount=thick * 0.5), mode=mode)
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


def _shape_solids(shape: Any) -> list[Any]:
    if shape is None:
        return []
    try:
        sols = list(shape.solids())
        return [s for s in sols if float(s.volume) > 1e-4]
    except Exception:
        try:
            if float(shape.volume) > 1e-4:
                return [shape]
        except Exception:
            pass
        return []


def _combine_bodies_to_part(bodies: dict[str, Any]) -> Any:
    valid_items = [b for b in bodies.values() if _shape_solids(b)]
    if not valid_items:
        return None
    if len(valid_items) == 1:
        return valid_items[0]
    return bd.Compound(children=valid_items)


def _apply_binary_solid_op(a: Any, b: Any, op: str) -> tuple[Any, str]:
    """Execute exact OpenCascade 3D Boolean between two solid shapes."""
    op_n = (op or "add").lower().strip()
    if op_n in ("add", "union", "fuse"):
        try:
            res = a + b
        except Exception:
            res = bd.Compound(children=[a, b])
        if not _shape_solids(res):
            raise ValueError("Phép Hợp nhất 3D (Union) trả về khối rỗng.")
        return res, "hợp nhất 3D (Union)"
    if op_n in ("cut", "subtract"):
        res = a - b
        if not _shape_solids(res):
            raise ValueError("Lệnh cắt/trừ 3D đã cắt hết toàn bộ khối gốc.")
        return res, "cắt trừ 3D (Subtract)"
    if op_n == "intersect":
        res = a & b
        if not _shape_solids(res):
            raise ValueError("Hai khối 3D không giao nhau — phép Lấy phần giao (Intersect) rỗng.")
        return res, "lấy phần giao 3D (Intersect)"
    if op_n in ("xor", "cut_overlap", "cut_middle_xor"):
        a_only = a - b
        b_only = b - a
        parts: list[Any] = []
        if _shape_solids(a_only):
            parts.append(a_only)
        if _shape_solids(b_only):
            parts.append(b_only)
        if not parts:
            raise ValueError("Phép Cắt bỏ phần chồng giữa 3D (XOR) trả về khối rỗng.")
        if len(parts) == 1:
            return parts[0], "cắt phần chồng giữa 3D (XOR)"
        try:
            res = parts[0] + parts[1]
            if not _shape_solids(res):
                res = bd.Compound(children=parts)
        except Exception:
            res = bd.Compound(children=parts)
        return res, "cắt phần chồng giữa 3D (XOR)"
    raise ValueError(f"Phép Boolean 3D không hỗ trợ: '{op}'")


def _apply_solid_boolean(
    current_part: Any,
    bodies: dict[str, Any],
    active_body: str,
    new_solid: Any,
    feat: dict[str, Any],
) -> tuple[Any, str, str]:
    """Integrate a newly created 3D solid into current_part & multi-body map."""
    b_op = str(feat.get("boolean_op", "add")).lower().strip()
    req_body = str(feat.get("body_name", "")).strip()

    if current_part is None:
        bname = req_body or "Body1"
        bodies.clear()
        bodies[bname] = new_solid
        return new_solid, bname, (f", khối '{bname}'" if req_body else "")

    if b_op == "new_body":
        if not bodies:
            bodies[active_body] = current_part
        base_name = req_body or f"Body{len(bodies) + 1}"
        bname = base_name
        suffix = 2
        while bname in bodies:
            bname = f"{base_name}_{suffix}"
            suffix += 1
        bodies[bname] = new_solid
        return _combine_bodies_to_part(bodies), bname, f", khối mới '{bname}'"

    if b_op in ("cut", "subtract", "intersect", "xor", "cut_overlap", "cut_middle_xor"):
        res, op_note = _apply_binary_solid_op(current_part, new_solid, b_op)
        bname = req_body or active_body or "Body1"
        bodies.clear()
        bodies[bname] = res
        return res, bname, f", {op_note}"

    # Default: fuse with current body (or active body)
    if len(bodies) > 1 and active_body in bodies:
        try:
            fused = bodies[active_body] + new_solid
            bodies[active_body] = fused
        except Exception:
            bodies[active_body] = bd.Compound(children=[bodies[active_body], new_solid])
        return _combine_bodies_to_part(bodies), active_body, ""

    res, _ = _apply_binary_solid_op(current_part, new_solid, "add")
    bodies.clear()
    bodies[active_body] = res
    return res, active_body, ""


def evaluate_feature_tree(
    sketches: list[dict[str, Any]],
    features: list[dict[str, Any]],
    material: dict[str, Any],
    process: str = "3d_print_fdm",
    apply_tolerance: bool = True,
    kerf_mm: float = 0.15,
) -> tuple[bd.Part | None, list[dict[str, Any]], float, list[dict[str, Any]]]:
    """Evaluate ordered SolidWorks 3D features on 2D sketches into a B-Rep solid or multi-body compound."""
    part, holes, primary_t, log, _bodies_meta = evaluate_feature_tree_with_bodies(
        sketches=sketches,
        features=features,
        material=material,
        process=process,
        apply_tolerance=apply_tolerance,
        kerf_mm=kerf_mm,
    )
    return part, holes, primary_t, log


def evaluate_feature_tree_with_bodies(
    sketches: list[dict[str, Any]],
    features: list[dict[str, Any]],
    material: dict[str, Any],
    process: str = "3d_print_fdm",
    apply_tolerance: bool = True,
    kerf_mm: float = 0.15,
) -> tuple[bd.Part | None, list[dict[str, Any]], float, list[dict[str, Any]], list[dict[str, Any]]]:
    """Evaluate ordered SolidWorks 3D features returning solid, holes, thickness, log, and Solid Bodies metadata."""
    sketch_map = {s["id"]: s for s in sketches if "id" in s}
    current_part: Any = None
    bodies: dict[str, Any] = {}
    active_body = "Body1"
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
                custom_origin = feat.get("custom_origin")
                custom_normal = feat.get("custom_normal")
                symmetric = bool(feat.get("symmetric", False))
                draft_deg = max(-35.0, min(35.0, float(feat.get("draft_deg", 0.0))))
                include_inline_cuts = bool(feat.get("apply_sketch_cuts", True))

                plane = _resolve_plane(plane_name, offset_mm, custom_origin, custom_normal)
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

                draft_deg = float(feat.get("draft_angle_deg", feat.get("draft_deg", 0.0)))
                draft_deg = max(-30.0, min(30.0, draft_deg))
                taper_kw = {"taper": draft_deg} if abs(draft_deg) >= 0.2 else {}
                taper_note = f", góc thoát {draft_deg:+.1f}°" if abs(draft_deg) >= 0.2 else ""
                try:
                    if symmetric:
                        solid = bd.extrude(sk_obj, amount=height / 2.0, both=True, **taper_kw)
                        mid_z = offset_mm
                        top_z = offset_mm + height / 2.0
                    else:
                        solid = bd.extrude(sk_obj, amount=height, **taper_kw)
                        mid_z = offset_mm + height / 2.0
                        top_z = offset_mm + height
                except Exception:
                    if symmetric:
                        solid = bd.extrude(sk_obj, amount=height / 2.0, both=True)
                        mid_z = offset_mm
                        top_z = offset_mm + height / 2.0
                    else:
                        solid = bd.extrude(sk_obj, amount=height)
                        mid_z = offset_mm + height / 2.0
                        top_z = offset_mm + height
                    taper_note = " (fallback không góc thoát)"

                if current_part is None:
                    primary_thickness = height
                current_part, active_body, bool_note = _apply_solid_boolean(
                    current_part, bodies, active_body, solid, feat
                )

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
                                bodies.clear()
                                bodies[active_body] = current_part

                draft_note = taper_note
                plane_label = "Mặt chọn 3D" if plane_name == "CUSTOM" else plane_name
                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Đùn +{height:.1f} mm ({plane_label}{draft_note}{bool_note})",
                    }
                )

            elif ftype == "loft_boss":
                # SolidWorks Multi-Section Loft (smooth organic curved robot shells / housings / ducts)
                sections_cfg = feat.get("loft_sections") or []
                loft_axis = str(feat.get("loft_axis", "Z")).upper().strip()
                ruled = bool(feat.get("ruled", False))
                if len(sections_cfg) < 2:
                    raise ValueError("Lệnh Chuyển tiếp (Loft) cần ít nhất 2 tiết diện ở 2 độ cao khác nhau")

                base_plane = bd.Plane.YZ if loft_axis == "X" else (bd.Plane.XZ if loft_axis == "Y" else bd.Plane.XY)
                built_sections: list[bd.Sketch] = []
                for sec in sections_cfg:
                    sec_off = float(sec.get("z_mm", 0.0))
                    sec_plane = base_plane.offset(sec_off)
                    sec_shape = str(sec.get("shape", "ellipse")).lower().strip()
                    sx = float(sec.get("x_mm", 0.0))
                    sy = float(sec.get("y_mm", 0.0))
                    sw = max(2.0, float(sec.get("width_mm", 60.0)))
                    sh = max(2.0, float(sec.get("height_mm", 40.0)))
                    scr = max(0.0, min(float(sec.get("corner_radius_mm", 8.0)), min(sw, sh) * 0.45))

                    if sec_shape == "sketch" and sec.get("sketch_id"):
                        sk_def = sketch_map.get(sec.get("sketch_id"))
                        if not sk_def:
                            raise ValueError(f"Không tìm thấy phác thảo '{sec.get('sketch_id')}' cho tiết diện Loft")
                        sk_obj, _ = _build_sketch_face(
                            sk_def.get("entities", []),
                            plane=sec_plane,
                            operation_filter="add",
                            material=material,
                            process=process,
                            apply_tolerance=apply_tolerance,
                            kerf_mm=kerf_mm,
                        )
                        if sk_obj is None:
                            raise ValueError(f"Phác thảo '{sk_def.get('name', sec.get('sketch_id'))}' chưa có hình tạo khối")
                        built_sections.append(sk_obj)
                    else:
                        with bd.BuildSketch(sec_plane) as sec_sk:
                            with bd.Locations((sx, sy, 0.0)):
                                if sec_shape == "circle":
                                    bd.Circle(radius=sw / 2.0)
                                elif sec_shape == "rect":
                                    if scr > 0.2:
                                        bd.RectangleRounded(sw, sh, radius=scr)
                                    else:
                                        bd.Rectangle(sw, sh)
                                else:
                                    bd.Ellipse(x_radius=sw / 2.0, y_radius=sh / 2.0)
                        built_sections.append(sec_sk.sketch)

                solid = bd.loft(built_sections, ruled=ruled)
                if current_part is None:
                    bb_s = solid.bounding_box()
                    primary_thickness = max(2.0, float(bb_s.size.Z))
                current_part, active_body, bool_note = _apply_solid_boolean(
                    current_part, bodies, active_body, solid, feat
                )

                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Chuyển tiếp Loft {len(built_sections)} tiết diện ({'mượt cong' if not ruled else 'thẳng'}, trục {loft_axis}{bool_note})",
                    }
                )

            elif ftype == "sweep_boss":
                # SolidWorks Curved Path Sweep (pipes, arches, curved arms, shell ribs)
                path_plane_name = str(feat.get("path_plane", "XZ")).upper().strip()
                raw_pts = feat.get("path_points") or [[0.0, 0.0], [25.0, 26.0], [60.0, 30.0], [90.0, 10.0]]
                pts_3d: list[tuple[float, float, float]] = []
                for pt in raw_pts:
                    if len(pt) >= 2:
                        u, v = float(pt[0]), float(pt[1])
                        if path_plane_name == "YZ":
                            p3 = (0.0, u, v)
                        elif path_plane_name == "XY":
                            p3 = (u, v, 0.0)
                        else:
                            p3 = (u, 0.0, v)
                        if not pts_3d or math.dist(p3, pts_3d[-1]) > 0.5:
                            pts_3d.append(p3)
                if len(pts_3d) < 2:
                    raise ValueError("Đường dẫn Sweep cần ít nhất 2 điểm dẫn hướng")

                with bd.BuildLine() as path_builder:
                    if len(pts_3d) == 2:
                        bd.Line(pts_3d[0], pts_3d[1])
                    else:
                        bd.Spline(*pts_3d)

                prof_plane = path_builder.line ^ 0
                prof_shape = str(feat.get("profile_shape", "ellipse")).lower().strip()
                pw = max(1.5, float(feat.get("profile_w_mm", 18.0)))
                ph = max(1.5, float(feat.get("profile_h_mm", 12.0)))

                if prof_shape == "sketch" and feat.get("sketch_id"):
                    sk_def = sketch_map.get(feat.get("sketch_id"))
                    if not sk_def:
                        raise ValueError("Không tìm thấy bản phác thảo tiết diện cho lệnh Quét Sweep")
                    prof_sk, _ = _build_sketch_face(
                        sk_def.get("entities", []),
                        plane=prof_plane,
                        operation_filter="add",
                        material=material,
                        process=process,
                        apply_tolerance=apply_tolerance,
                        kerf_mm=kerf_mm,
                    )
                    if prof_sk is None:
                        raise ValueError("Phác thảo tiết diện Sweep chưa có hình tạo khối")
                else:
                    with bd.BuildSketch(prof_plane) as pb:
                        if prof_shape == "circle":
                            bd.Circle(radius=pw / 2.0)
                        elif prof_shape == "rect":
                            bd.RectangleRounded(pw, ph, radius=min(pw, ph) * 0.22)
                        else:
                            bd.Ellipse(x_radius=pw / 2.0, y_radius=ph / 2.0)
                    prof_sk = pb.sketch

                solid = bd.sweep(prof_sk, path=path_builder.wire())
                if current_part is None:
                    primary_thickness = min(pw, ph)
                current_part, active_body, bool_note = _apply_solid_boolean(
                    current_part, bodies, active_body, solid, feat
                )

                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Quét đường cong Sweep ({len(pts_3d)} điểm, tiết diện {pw:.0f}x{ph:.0f} mm{bool_note})",
                    }
                )

            elif ftype == "dome":
                # SolidWorks Curved Dome / Organic Shell Cap on top/bottom/side of solid (or standalone)
                dome_h = max(2.0, float(feat.get("dome_height_mm", 18.0)))
                dome_face = str(feat.get("dome_face", "top")).lower().strip()
                if current_part is not None:
                    bb = current_part.bounding_box()
                    cx = float(bb.center().X)
                    cy = float(bb.center().Y)
                    rx = max(4.0, float(bb.size.X) / 2.0)
                    ry = max(4.0, float(bb.size.Y) / 2.0)
                    z_base = float(bb.max.Z) if dome_face != "bottom" else float(bb.min.Z)
                else:
                    cx, cy, z_base = 0.0, 0.0, 0.0
                    rx = max(5.0, float(feat.get("width_mm", 90.0)) / 2.0)
                    ry = max(5.0, float(feat.get("depth_mm", 70.0)) / 2.0)

                z_sign = -1.0 if dome_face == "bottom" else 1.0
                # Smooth 4-section ellipsoidal dome loft (matches rectangular/elliptical housing footprint)
                dome_secs: list[bd.Sketch] = []
                for frac_z, frac_r in ((0.0, 0.99), (0.35, 0.91), (0.72, 0.68), (0.96, 0.28)):
                    pz = z_base + z_sign * dome_h * frac_z
                    with bd.BuildSketch(bd.Plane.XY.offset(pz)) as dsk:
                        with bd.Locations((cx, cy, 0.0)):
                            bd.Ellipse(x_radius=max(1.2, rx * frac_r), y_radius=max(1.2, ry * frac_r))
                    dome_secs.append(dsk.sketch)
                dome_solid = bd.loft(dome_secs, ruled=False)
                if current_part is None:
                    primary_thickness = dome_h
                else:
                    dome_b_op = str(feat.get("boolean_op", "add")).lower().strip()
                    if dome_b_op == "add":
                        # Overlap slightly 0.4mm into base solid for clean watertight boolean union
                        dome_solid = dome_solid.moved(bd.Location((0.0, 0.0, -z_sign * 0.4)))
                current_part, active_body, bool_note = _apply_solid_boolean(
                    current_part, bodies, active_body, dome_solid, feat
                )

                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Tạo vòm cong Dome cao {dome_h:.1f} mm (mặt {dome_face}{bool_note})",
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
                current_part, active_body, bool_note = _apply_solid_boolean(
                    current_part, bodies, active_body, solid, feat
                )

                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Quay tròn {angle_deg:.0f} độ quanh trục {rev_axis_name}{bool_note}",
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
                custom_origin = feat.get("custom_origin")
                custom_normal = feat.get("custom_normal")

                bbox = current_part.bounding_box()
                if plane_name == "CUSTOM" and custom_origin and custom_normal:
                    span = max(float(bbox.size.X), float(bbox.size.Y), float(bbox.size.Z), 10.0)
                    cut_plane = _resolve_plane("CUSTOM", 0.5, custom_origin, custom_normal)
                    cut_amount = -(span + 4.0) if through_all else -(depth + 0.6)
                elif plane_name == "XZ":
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
                edge_ids = feat.get("edge_ids") or []
                edges = current_part.edges()
                used_selected = False
                if edge_sel == "selected" and edge_ids:
                    all_edges_list = list(edges)
                    target_edges = [
                        all_edges_list[int(i)]
                        for i in edge_ids
                        if isinstance(i, (int, float)) and 0 <= int(i) < len(all_edges_list)
                    ]
                    if not target_edges:
                        raise ValueError("Các cạnh đã chọn không còn tồn tại trên khối — hãy chọn lại cạnh.")
                    used_selected = True
                elif edge_sel == "vertical":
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
                label = f"{len(target_edges)} cạnh chọn" if used_selected else edge_sel
                feature_log.append(
                    {"id": fid, "type": ftype, "status": "OK", "message": f"Bo tròn R{radius:.1f} ({label})"}
                )

            elif ftype == "chamfer":
                if current_part is None:
                    raise ValueError("Cần tạo khối 3D trước khi vát mép")
                dist = max(0.2, float(feat.get("distance_mm", 1.0)))
                edge_sel = str(feat.get("edges", "top")).lower()
                edge_ids = feat.get("edge_ids") or []
                edges = current_part.edges()
                used_selected = False
                if edge_sel == "selected" and edge_ids:
                    all_edges_list = list(edges)
                    target_edges = [
                        all_edges_list[int(i)]
                        for i in edge_ids
                        if isinstance(i, (int, float)) and 0 <= int(i) < len(all_edges_list)
                    ]
                    if not target_edges:
                        raise ValueError("Các cạnh đã chọn không còn tồn tại trên khối — hãy chọn lại cạnh.")
                    used_selected = True
                elif edge_sel == "vertical":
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
                    raise ValueError("Không tìm thấy nhóm cạnh phù hợp để vát mép")
                try:
                    current_part = bd.chamfer(target_edges, length=dist)
                except Exception as exc:
                    raise ValueError(
                        f"Khoảng vát {dist:.1f} mm quá lớn so với chiều dày — hãy giảm khoảng vát."
                    ) from exc
                label = f"{len(target_edges)} cạnh chọn" if used_selected else edge_sel
                feature_log.append(
                    {"id": fid, "type": ftype, "status": "OK", "message": f"Vát mép {dist:.1f} mm ({label})"}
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
                except Exception:
                    try:
                        current_part = bd.offset(
                            current_part,
                            amount=-wall_t,
                            openings=open_face,
                            kind=bd.Kind.INTERSECTION,
                        )
                    except Exception as exc:
                        # Bulletproof fallback for organic Loft/Dome shells: inner-scaled core subtraction
                        try:
                            bb = current_part.bounding_box()
                            sx = max(0.4, (float(bb.size.X) - 2.0 * wall_t) / max(1.0, float(bb.size.X)))
                            sy = max(0.4, (float(bb.size.Y) - 2.0 * wall_t) / max(1.0, float(bb.size.Y)))
                            sz = max(0.4, (float(bb.size.Z) - wall_t) / max(1.0, float(bb.size.Z)))
                            s_uni = min(sx, sy, sz)
                            inner = current_part.scale(s_uni)
                            ibb = inner.bounding_box()
                            dx = float(bb.center().X - ibb.center().X)
                            dy = float(bb.center().Y - ibb.center().Y)
                            if opening == "bottom":
                                dz = float(bb.min.Z - ibb.min.Z) - 0.8
                            elif opening == "top":
                                dz = float(bb.max.Z - ibb.max.Z) + 0.8
                            else:
                                dz = float(bb.center().Z - ibb.center().Z)
                            inner = inner.moved(bd.Location((dx, dy, dz)))
                            current_part = current_part - inner
                        except Exception:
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

            elif ftype == "pattern_3d":
                if current_part is None:
                    raise ValueError("Cần tạo khối 3D trước khi nhân bản mảng 3D (Pattern)")
                mode = str(feat.get("pattern_mode", "linear")).lower().strip()
                base_solid = current_part
                if mode == "circular":
                    count = max(2, min(24, int(feat.get("count", 4))))
                    angle_span = max(15.0, min(360.0, float(feat.get("angle_span_deg", 360.0))))
                    axis_name = str(feat.get("pattern_axis", "Z")).upper().strip()
                    rot_axis = (
                        bd.Axis.X
                        if axis_name == "X"
                        else (bd.Axis.Y if axis_name == "Y" else bd.Axis.Z)
                    )
                    step_deg = (
                        angle_span / count
                        if abs(angle_span - 360.0) < 0.1
                        else angle_span / max(1, count - 1)
                    )
                    combined = base_solid
                    for k in range(1, count):
                        combined = combined + base_solid.rotate(rot_axis, k * step_deg)
                    current_part = combined
                    feature_log.append(
                        {
                            "id": fid,
                            "type": ftype,
                            "status": "OK",
                            "message": f"Mảng tròn {count}x quanh {axis_name} ({angle_span:.0f}°)",
                        }
                    )
                else:
                    cx = max(1, min(12, int(feat.get("count_x", 2))))
                    cy = max(1, min(12, int(feat.get("count_y", 1))))
                    sx = float(feat.get("spacing_x_mm", 30.0))
                    sy = float(feat.get("spacing_y_mm", 30.0))
                    combined = base_solid
                    total_added = 0
                    for ix in range(cx):
                        for iy in range(cy):
                            if ix == 0 and iy == 0:
                                continue
                            combined = combined + base_solid.moved(
                                bd.Location((ix * sx, iy * sy, 0.0))
                            )
                            total_added += 1
                    current_part = combined
                    feature_log.append(
                        {
                            "id": fid,
                            "type": ftype,
                            "status": "OK",
                            "message": f"Mảng tuyến tính {cx}x{cy} ({total_added + 1} bản, bước {sx:.0f}/{sy:.0f} mm)",
                        }
                    )

            elif ftype == "mounting_boss":
                # Screw Mounting Bosses / Heat-Set Insert Standoffs for 3D-printed robot shells
                outer_d = max(3.0, float(feat.get("outer_d_mm", 8.0)))
                inner_d_raw = feat.get("inner_d_mm")
                if inner_d_raw is None:
                    ts = str(feat.get("thread_size", "M3"))
                    hspec = resolve_hole_spec(
                        thread_size=ts,
                        hole_fit=str(feat.get("hole_fit", "heat_set_insert")),
                        material=material,
                        process=process,
                        apply_tolerance=apply_tolerance,
                        kerf_mm=kerf_mm,
                    )
                    inner_d = float(hspec["final_hole_d_mm"])
                else:
                    inner_d = max(0.8, min(outer_d - 1.2, float(inner_d_raw)))
                height_mm = max(2.0, float(feat.get("height_mm", 12.0)))
                z_base = float(feat.get("z_base_mm", 0.0))
                raw_pts = feat.get("points") or [[20.0, 20.0], [-20.0, 20.0], [-20.0, -20.0], [20.0, -20.0]]
                pts = [(float(p[0]), float(p[1])) for p in raw_pts if len(p) >= 2]
                if not pts:
                    raise ValueError("Chưa có tọa độ (X, Y) nào cho trụ bắt vít")

                mid_z = z_base + height_mm / 2.0
                with bd.BuildPart() as boss_outer:
                    for px, py in pts:
                        with bd.Locations((px, py, mid_z)):
                            bd.Cylinder(radius=outer_d / 2.0, height=height_mm)
                with bd.BuildPart() as boss_inner:
                    for px, py in pts:
                        with bd.Locations((px, py, z_base + height_mm / 2.0 + 0.2)):
                            bd.Cylinder(radius=inner_d / 2.0, height=height_mm + 0.4)

                if current_part is None:
                    current_part = boss_outer.part - boss_inner.part
                    primary_thickness = max(2.0, (outer_d - inner_d) / 2.0)
                else:
                    current_part = (current_part + boss_outer.part) - boss_inner.part

                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Tạo {len(pts)} trụ bắt vít D{outer_d:.1f}/d{inner_d:.1f} cao {height_mm:.1f} mm",
                    }
                )

            elif ftype == "split_body":
                if current_part is None:
                    raise ValueError("Cần tạo khối 3D trước khi tách vỏ (Split Body)")
                plane_name = str(feat.get("plane", "XY")).upper().strip()
                offset_mm = float(feat.get("z_offset_mm", 0.0))
                keep = str(feat.get("keep", "positive")).lower().strip()
                bisect_plane = _resolve_plane(plane_name, offset_mm)
                keep_enum = bd.Keep.TOP if keep != "negative" else bd.Keep.BOTTOM
                try:
                    res = bd.split(current_part, bisect_by=bisect_plane, keep=keep_enum)
                except Exception as exc:
                    raise ValueError(
                        f"Không thể tách khối bằng mặt {plane_name} tại {offset_mm:.1f} mm: {exc}"
                    ) from exc
                if res is None or float(res.volume) < 1e-3:
                    raise ValueError(
                        f"Mặt cắt {plane_name} tại {offset_mm:.1f} mm nằm ngoài khối — hãy chỉnh lại vị trí Offset."
                    )
                current_part = res
                keep_lbl = "nửa dương (+)" if keep != "negative" else "nửa âm (-)"
                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Tách vỏ theo {plane_name} ({offset_mm:+.1f} mm, giữ {keep_lbl})",
                    }
                )

            elif ftype == "revolve_cut":
                if current_part is None:
                    raise ValueError("Cần tạo khối 3D cơ sở trước khi dùng lệnh Tiện rãnh (Revolve Cut)")
                sk_id = feat.get("sketch_id")
                sk_def = sketch_map.get(sk_id)
                if not sk_def:
                    raise ValueError(f"Không tìm thấy bản phác thảo '{sk_id}'")
                angle_deg = max(10.0, min(360.0, float(feat.get("angle_deg", 360.0))))
                rev_axis_name = str(feat.get("revolve_axis", "Z")).upper()
                plane = bd.Plane.XY if rev_axis_name == "X" else bd.Plane.XZ
                rev_axis = bd.Axis.X if rev_axis_name == "X" else bd.Axis.Z
                ents = sk_def.get("entities", [])
                target_ents = ents if any(e.get("op") == "add" for e in ents) else [{**e, "op": "add"} for e in ents]
                sk_obj, _ = _build_sketch_face(
                    target_ents,
                    plane=plane,
                    operation_filter="add",
                    material=material,
                    process=process,
                    apply_tolerance=apply_tolerance,
                    kerf_mm=kerf_mm,
                )
                if sk_obj is None:
                    raise ValueError("Bản phác thảo tiện rãnh chưa có biên dạng hợp lệ ở phía dương trục quay")
                cut_solid = bd.revolve(sk_obj, axis=rev_axis, revolution_arc=angle_deg)
                current_part = current_part - cut_solid
                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Tiện rãnh {angle_deg:.0f}° quanh trục {rev_axis_name}",
                    }
                )

            elif ftype == "rib":
                # SolidWorks structural stiffening rib / triangular gusset connecting (x1,y1)->(x2,y2)
                x1 = float(feat.get("x1_mm", -25.0))
                y1 = float(feat.get("y1_mm", 0.0))
                x2 = float(feat.get("x2_mm", 25.0))
                y2 = float(feat.get("y2_mm", 0.0))
                thickness_mm = max(1.0, float(feat.get("thickness_mm", feat.get("wall_thickness_mm", 3.5))))
                height_mm = max(2.0, float(feat.get("height_mm", 18.0)))
                z_base = float(feat.get("z_base_mm", 0.0))
                gusset = bool(feat.get("gusset", True))
                length = math.hypot(x2 - x1, y2 - y1)
                if length < 2.0:
                    raise ValueError("Chiều dài gân tăng cứng phải >= 2 mm")
                angle_deg = math.degrees(math.atan2(y2 - y1, x2 - x1))
                cx_r = (x1 + x2) * 0.5
                cy_r = (y1 + y2) * 0.5
                rib_plane = bd.Plane(
                    origin=(cx_r, cy_r, z_base),
                    x_dir=(math.cos(math.radians(angle_deg)), math.sin(math.radians(angle_deg)), 0.0),
                    z_dir=(-math.sin(math.radians(angle_deg)), math.cos(math.radians(angle_deg)), 0.0),
                )
                with bd.BuildSketch(rib_plane) as rsk:
                    if gusset:
                        bd.Polygon([(-length * 0.5, 0.0), (length * 0.5, 0.0), (-length * 0.5, height_mm)], align=None)
                    else:
                        bd.Polygon(
                            [
                                (-length * 0.5, 0.0),
                                (length * 0.5, 0.0),
                                (length * 0.5, height_mm),
                                (-length * 0.5, height_mm),
                            ],
                            align=None,
                        )
                rib_solid = bd.extrude(rsk.sketch, amount=thickness_mm * 0.5, both=True)
                if current_part is None:
                    current_part = rib_solid
                    primary_thickness = thickness_mm
                else:
                    current_part = current_part + rib_solid
                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Gân tăng cứng {'tam giác' if gusset else 'chữ nhật'} L={length:.1f} x H={height_mm:.1f} x t={thickness_mm:.1f} mm",
                    }
                )

            elif ftype == "gear_involute":
                # True mathematical ISO involute spur gear with bore, optional hub & keyway
                mod = max(0.5, min(10.0, float(feat.get("module_mm", 2.0))))
                z_teeth = max(8, min(80, int(feat.get("teeth", 20))))
                pa_deg = max(14.5, min(25.0, float(feat.get("pressure_angle_deg", 20.0))))
                thk = max(1.5, float(feat.get("thickness_mm", feat.get("height_mm", 8.0))))
                bore_d = max(0.0, float(feat.get("bore_d_mm", 5.0)))
                hub_d = max(0.0, float(feat.get("hub_d_mm", 0.0)))
                hub_h = max(0.0, float(feat.get("hub_h_mm", 0.0)))
                keyway_w = max(0.0, float(feat.get("keyway_w_mm", 0.0)))
                z_off = float(feat.get("z_offset_mm", 0.0))

                alpha = math.radians(pa_deg)
                r_p = 0.5 * mod * z_teeth
                r_b = r_p * math.cos(alpha)
                r_a = r_p + mod
                r_f = max(1.0, r_p - 1.25 * mod)
                inv_alpha = math.tan(alpha) - alpha
                half_tooth_ang = math.pi / (2.0 * z_teeth) + inv_alpha

                t_start = math.sqrt(max(0.0, (max(r_f, r_b) / r_b) ** 2 - 1.0))
                t_end = math.sqrt(max(0.0, (r_a / r_b) ** 2 - 1.0))
                n_flank = 5

                gear_pts: list[tuple[float, float]] = []
                for k in range(z_teeth):
                    theta_c = (2.0 * math.pi * k) / z_teeth
                    # Root arc start -> left involute flank up -> tip -> right flank down
                    flank_l_ang = theta_c - half_tooth_ang
                    flank_r_ang = theta_c + half_tooth_ang
                    if r_f < r_b:
                        gear_pts.append((r_f * math.cos(flank_l_ang), r_f * math.sin(flank_l_ang)))
                    for s in range(n_flank):
                        t = t_start + (t_end - t_start) * (s / max(1, n_flank - 1))
                        r_t = r_b * math.sqrt(1.0 + t * t)
                        inv_t = math.atan(t) - t
                        ang = flank_l_ang - inv_t
                        gear_pts.append((r_t * math.cos(ang), r_t * math.sin(ang)))
                    for s in range(n_flank - 1, -1, -1):
                        t = t_start + (t_end - t_start) * (s / max(1, n_flank - 1))
                        r_t = r_b * math.sqrt(1.0 + t * t)
                        inv_t = math.atan(t) - t
                        ang = flank_r_ang + inv_t
                        gear_pts.append((r_t * math.cos(ang), r_t * math.sin(ang)))
                    if r_f < r_b:
                        gear_pts.append((r_f * math.cos(flank_r_ang), r_f * math.sin(flank_r_ang)))

                # Deduplicate adjacent close vertices
                clean_pts: list[tuple[float, float]] = []
                for pt in gear_pts:
                    if not clean_pts or math.hypot(pt[0] - clean_pts[-1][0], pt[1] - clean_pts[-1][1]) > 0.04:
                        clean_pts.append(pt)
                if len(clean_pts) >= 3 and math.hypot(clean_pts[0][0] - clean_pts[-1][0], clean_pts[0][1] - clean_pts[-1][1]) < 0.04:
                    clean_pts.pop()

                gear_plane = bd.Plane.XY.offset(z_off)
                with bd.BuildSketch(gear_plane) as gsk:
                    bd.Polygon(clean_pts, align=None)
                gear_solid = bd.extrude(gsk.sketch, amount=thk)

                if hub_d > bore_d + 1.5 and hub_h > 0.5:
                    with bd.BuildPart() as hub_bp:
                        with bd.Locations((0.0, 0.0, z_off + thk + hub_h * 0.5)):
                            bd.Cylinder(radius=hub_d * 0.5, height=hub_h)
                    gear_solid = gear_solid + hub_bp.part

                total_h = thk + (hub_h if (hub_d > bore_d + 1.5 and hub_h > 0.5) else 0.0)
                if bore_d > 0.8 and bore_d < r_f * 1.85:
                    with bd.BuildPart() as bore_bp:
                        with bd.Locations((0.0, 0.0, z_off + total_h * 0.5)):
                            bd.Cylinder(radius=bore_d * 0.5, height=total_h + 2.0)
                    gear_solid = gear_solid - bore_bp.part
                    if keyway_w > 0.6 and keyway_w < bore_d * 0.7:
                        kw_depth = keyway_w * 0.55
                        with bd.BuildPart() as kw_bp:
                            with bd.Locations((bore_d * 0.5, 0.0, z_off + total_h * 0.5)):
                                bd.Box(kw_depth * 2.0, keyway_w, total_h + 2.0)
                        gear_solid = gear_solid - kw_bp.part

                if current_part is None:
                    primary_thickness = thk
                current_part, active_body, bool_note = _apply_solid_boolean(
                    current_part, bodies, active_body, gear_solid, feat
                )

                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Bánh răng thân khai m={mod:.1f}, Z={z_teeth} (Dp={2*r_p:.1f} mm, Da={2*r_a:.1f} mm, lỗ Ø{bore_d:.1f}{bool_note})",
                    }
                )

            elif ftype == "helix_sweep":
                # SolidWorks Helix/Spiral Sweep (Leadscrew TR/ACME threads, springs, worms)
                pitch = max(0.8, min(40.0, float(feat.get("pitch_mm", 4.0))))
                height = max(2.0, min(300.0, float(feat.get("height_mm", 36.0))))
                radius = max(1.5, min(80.0, float(feat.get("radius_mm", 6.0))))
                prof_shape = str(feat.get("profile_shape", "trapezoidal")).lower().strip()
                pw = max(0.4, min(pitch * 0.72, float(feat.get("profile_w_mm", min(1.6, pitch * 0.5)))))
                ph = max(0.4, min(radius * 0.85, float(feat.get("profile_h_mm", 1.5))))
                lefthand = bool(feat.get("lefthand", False))
                add_core_shaft = bool(feat.get("add_core_shaft", True))
                z_off = float(feat.get("z_offset_mm", 0.0))

                hx = bd.Helix(
                    pitch=pitch,
                    height=height,
                    radius=radius,
                    center=(0.0, 0.0, z_off),
                    lefthand=lefthand,
                )
                prof_plane = hx ^ 0
                with bd.BuildSketch(prof_plane) as psk:
                    if prof_shape == "circle":
                        bd.Circle(radius=pw * 0.5)
                    elif prof_shape == "rect":
                        bd.Rectangle(ph, pw)
                    elif prof_shape == "triangular":
                        bd.Polygon(
                            [
                                (-ph * 0.3, -pw * 0.5),
                                (ph * 0.7, 0.0),
                                (-ph * 0.3, pw * 0.5),
                            ],
                            align=None,
                        )
                    else:
                        # Standard trapezoidal TR/ACME leadscrew thread tooth
                        bd.Polygon(
                            [
                                (-ph * 0.35, -pw * 0.5),
                                (ph * 0.65, -pw * 0.24),
                                (ph * 0.65, pw * 0.24),
                                (-ph * 0.35, pw * 0.5),
                            ],
                            align=None,
                        )

                try:
                    thread_solid = bd.sweep(psk.sketch, path=hx, is_frenet=True)
                except Exception:
                    thread_solid = bd.sweep(psk.sketch, path=hx)

                if add_core_shaft:
                    core_r = max(0.8, radius - ph * 0.15)
                    with bd.BuildPart() as shaft_bp:
                        with bd.Locations((0.0, 0.0, z_off + height * 0.5)):
                            bd.Cylinder(radius=core_r, height=height)
                    try:
                        solid = shaft_bp.part + thread_solid
                    except Exception:
                        solid = bd.Compound(children=[shaft_bp.part, thread_solid])
                else:
                    solid = thread_solid

                if current_part is None:
                    primary_thickness = ph
                current_part, active_body, bool_note = _apply_solid_boolean(
                    current_part, bodies, active_body, solid, feat
                )
                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Xoắn ốc {prof_shape} R={radius:.1f} p={pitch:.1f} H={height:.0f} mm{' (lõi đặc)' if add_core_shaft else ''}{bool_note}",
                    }
                )

            elif ftype == "datum_plane":
                base_name = str(feat.get("base_plane", "XY")).upper().strip()
                off = float(feat.get("offset_mm", feat.get("z_offset_mm", 0.0)))
                tx = math.radians(float(feat.get("tilt_x_deg", 0.0)))
                ty = math.radians(float(feat.get("tilt_y_deg", 0.0)))
                if base_name == "XZ":
                    orig = (0.0, -off, 0.0)
                    nx, ny, nz = 0.0, -1.0, 0.0
                elif base_name == "YZ":
                    orig = (off, 0.0, 0.0)
                    nx, ny, nz = 1.0, 0.0, 0.0
                else:
                    orig = (0.0, 0.0, off)
                    nx, ny, nz = 0.0, 0.0, 1.0
                # Rotate normal by tilt_x then tilt_y
                ny1 = ny * math.cos(tx) - nz * math.sin(tx)
                nz1 = ny * math.sin(tx) + nz * math.cos(tx)
                nx2 = nx * math.cos(ty) + nz1 * math.sin(ty)
                nz2 = -nx * math.sin(ty) + nz1 * math.cos(ty)
                nlen = math.hypot(nx2, ny1, nz2) or 1.0
                norm = [round(nx2 / nlen, 4), round(ny1 / nlen, 4), round(nz2 / nlen, 4)]
                feature_log.append(
                    {
                        "id": fid,
                        "type": ftype,
                        "status": "OK",
                        "message": f"Mặt chuẩn từ {base_name} (offset {off:+.1f} mm)",
                        "datum_origin": [round(orig[0], 3), round(orig[1], 3), round(orig[2], 3)],
                        "datum_normal": norm,
                    }
                )

            elif ftype == "boolean_combine":
                combine_op = str(feat.get("combine_op", "subtract")).lower().strip()
                tool_payload = feat.get("tool_part_payload")
                if isinstance(tool_payload, dict) and (tool_payload.get("features") or []):
                    # Cross-Part 3D Boolean Combine!
                    tool_part_raw, _, _, _ = evaluate_feature_tree(
                        sketches=tool_payload.get("sketches") or [],
                        features=tool_payload.get("features") or [],
                        material=material,
                        process=process,
                        apply_tolerance=apply_tolerance,
                        kerf_mm=kerf_mm,
                    )
                    if tool_part_raw is None:
                        raise ValueError("Chi tiết công cụ (Cross-Part) chưa có khối 3D hợp lệ.")
                    rx, ry, rz = (tool_payload.get("rot_deg") or [0.0, 0.0, 0.0])[:3]
                    dx, dy, dz = (tool_payload.get("offset_mm") or [0.0, 0.0, 0.0])[:3]
                    tool_solid: Any = tool_part_raw
                    if abs(float(rx)) > 1e-4:
                        tool_solid = tool_solid.rotate(bd.Axis.X, float(rx))
                    if abs(float(ry)) > 1e-4:
                        tool_solid = tool_solid.rotate(bd.Axis.Y, float(ry))
                    if abs(float(rz)) > 1e-4:
                        tool_solid = tool_solid.rotate(bd.Axis.Z, float(rz))
                    if math.hypot(float(dx), float(dy), float(dz)) > 1e-4:
                        tool_solid = tool_solid.moved(bd.Location((float(dx), float(dy), float(dz))))
                    if current_part is None:
                        raise ValueError("Cần tạo khối gốc trước khi tổ hợp với chi tiết khác (Cross-Part).")
                    target_name = str(feat.get("target_body", "")).strip() or active_body
                    base_shape = bodies.get(target_name, current_part)
                    res, op_note = _apply_binary_solid_op(base_shape, tool_solid, combine_op)
                    bodies[target_name] = res
                    active_body = target_name
                    current_part = _combine_bodies_to_part(bodies)
                    tool_lbl = str(tool_payload.get("name") or feat.get("tool_part_id") or "Part khác")
                    feature_log.append(
                        {
                            "id": fid,
                            "type": ftype,
                            "status": "OK",
                            "message": f"Tổ hợp chéo '{target_name}' với '{tool_lbl}': {op_note}",
                        }
                    )
                else:
                    avail = list(bodies.keys())
                    if len(avail) < 2:
                        raise ValueError(
                            "Lệnh Tổ hợp khối 3D (Combine) cần ít nhất 2 khối độc lập hoặc chọn 1 chi tiết khác (Cross-Part). "
                            "Hãy tạo thêm khối với chế độ 'Khối mới (New Body)'."
                        )
                    target_name = str(feat.get("target_body", "")).strip() or avail[0]
                    tool_name = str(feat.get("tool_body", "")).strip() or (
                        avail[-1] if avail[-1] != target_name else avail[0]
                    )
                    if target_name not in bodies or tool_name not in bodies:
                        raise ValueError(
                            f"Không tìm thấy khối '{target_name}' hoặc '{tool_name}'. Khối hiện có: {avail}"
                        )
                    if target_name == tool_name:
                        raise ValueError(
                            f"Khối gốc và khối công cụ phải khác nhau (đang đều là '{target_name}')."
                        )
                    res, op_note = _apply_binary_solid_op(bodies[target_name], bodies[tool_name], combine_op)
                    del bodies[tool_name]
                    bodies[target_name] = res
                    active_body = target_name
                    current_part = _combine_bodies_to_part(bodies)
                    feature_log.append(
                        {
                            "id": fid,
                            "type": ftype,
                            "status": "OK",
                            "message": f"Tổ hợp '{target_name}' với '{tool_name}': {op_note} (còn {len(bodies)} khối)",
                        }
                    )

            else:
                feature_log.append(
                    {"id": fid, "type": ftype, "status": "WARN", "message": f"Chưa hỗ trợ lệnh: {ftype}"}
                )
        except Exception as exc:
            feature_log.append(
                {"id": fid, "type": ftype, "status": "ERROR", "message": str(exc)}
            )
        else:
            # Keep single-body map synced after mutating features (cut/fillet/chamfer/shell/split/hole/rib/etc.)
            if (
                current_part is not None
                and ftype
                not in (
                    "extrude_boss",
                    "loft_boss",
                    "sweep_boss",
                    "dome",
                    "revolve_boss",
                    "gear_involute",
                    "helix_sweep",
                    "datum_plane",
                    "boolean_combine",
                )
            ):
                bodies.clear()
                bodies[active_body] = current_part

    bodies_metadata: list[dict[str, Any]] = []
    for bname, bshape in bodies.items():
        try:
            bb = bshape.bounding_box()
            bodies_metadata.append(
                {
                    "name": bname,
                    "volume_cm3": round(float(bshape.volume) / 1000.0, 4),
                    "bbox_min_mm": [round(float(bb.min.X), 2), round(float(bb.min.Y), 2), round(float(bb.min.Z), 2)],
                    "bbox_max_mm": [round(float(bb.max.X), 2), round(float(bb.max.Y), 2), round(float(bb.max.Z), 2)],
                }
            )
        except Exception:
            continue

    return current_part, all_iso_holes, primary_thickness, feature_log, bodies_metadata
