"""OpenCascade 2D Face Boolean & Power-Trim Engine for Tab 1 (AutoCAD 2D) and Tab 2 (3D Sketch).

Supports exact B-Rep 2D Face operations via build123d / OpenCascade:
  - union:       Fuse overlapping contours into clean merged outer/inner polygon loops.
  - subtract:    Subtract shapes[1:] from shapes[0].
  - intersect:   Keep only the overlapping region shared across all selected shapes.
  - xor:         Carve out overlapping middle regions: (A - B) + (B - A).
  - trim_region: Click any point (x, y) to delete only that atomic planar sub-region
                 (overlapping middle zone OR protruding outer wing).
"""

from __future__ import annotations

import math
import uuid
from typing import Any

import build123d as bd

from .feature_engine import _build_sketch_face


def _shape_faces(shape: Any) -> list[bd.Face]:
    if shape is None:
        return []
    try:
        faces = list(shape.faces())
        return [f for f in faces if float(f.area) > 0.05]
    except Exception:
        if isinstance(shape, bd.Face) and float(shape.area) > 0.05:
            return [shape]
        return []


def _bbox_overlaps_2d(a: Any, b: Any, tol: float = 1e-4) -> bool:
    try:
        ba = a.bounding_box()
        bb = b.bounding_box()
        if float(ba.max.X) < float(bb.min.X) - tol or float(bb.max.X) < float(ba.min.X) - tol:
            return False
        if float(ba.max.Y) < float(bb.min.Y) - tol or float(bb.max.Y) < float(ba.min.Y) - tol:
            return False
        return True
    except Exception:
        return True


def _combine_faces_shape(faces: list[bd.Face]) -> Any:
    valid = [f for f in faces if float(f.area) > 0.05]
    if not valid:
        return None
    if len(valid) == 1:
        return valid[0]
    acc: Any = valid[0]
    for f in valid[1:]:
        try:
            acc = acc + f
        except Exception:
            acc = bd.Compound(children=[acc, f])
    return acc


def _safe_fuse(a: Any, b: Any) -> Any:
    fa = _shape_faces(a)
    fb = _shape_faces(b)
    if not fa:
        return _combine_faces_shape(fb)
    if not fb:
        return _combine_faces_shape(fa)
    try:
        res = a + b
        if _shape_faces(res):
            return res
    except Exception:
        pass
    return bd.Compound(children=[*fa, *fb])


def _safe_cut(a: Any, b: Any) -> Any:
    fa = _shape_faces(a)
    if not fa:
        return None
    fb = _shape_faces(b)
    if not fb:
        return _combine_faces_shape(fa)
    if not _bbox_overlaps_2d(a, b):
        return _combine_faces_shape(fa)
    try:
        res = a - b
        rem = _shape_faces(res)
        return _combine_faces_shape(rem) if rem else None
    except Exception:
        # Iterative face-by-face cut fallback for Compounds
        out_faces: list[bd.Face] = []
        for f_item in fa:
            cur: Any = f_item
            for cutter in fb:
                if cur is None:
                    break
                if not _bbox_overlaps_2d(cur, cutter):
                    continue
                try:
                    cur = cur - cutter
                except Exception:
                    pass
            out_faces.extend(_shape_faces(cur))
        return _combine_faces_shape(out_faces)


def _safe_intersect(a: Any, b: Any) -> Any:
    fa = _shape_faces(a)
    fb = _shape_faces(b)
    if not fa or not fb:
        return None
    if not _bbox_overlaps_2d(a, b):
        return None
    try:
        res = a & b
        rem = _shape_faces(res)
        return _combine_faces_shape(rem) if rem else None
    except Exception:
        out_faces: list[bd.Face] = []
        for f_a in fa:
            for f_b in fb:
                if not _bbox_overlaps_2d(f_a, f_b):
                    continue
                try:
                    r = f_a & f_b
                    out_faces.extend(_shape_faces(r))
                except Exception:
                    pass
        return _combine_faces_shape(out_faces)


def _entity_to_shape(
    ent: dict[str, Any],
    material: dict[str, Any],
    process: str,
    apply_tolerance: bool,
    kerf_mm: float,
) -> Any:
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
    except Exception:
        return None
    if sk is None:
        return None
    return _combine_faces_shape(_shape_faces(sk))


def _wire_to_points(wire: bd.Wire, max_seg_mm: float = 1.6) -> list[list[float]]:
    try:
        edges = list(wire.ordered_edges())
    except Exception:
        edges = list(wire.edges())

    pts: list[list[float]] = []

    def _push(px: float, py: float) -> None:
        rx = round(float(px), 3)
        ry = round(float(py), 3)
        if not pts or math.hypot(rx - pts[-1][0], ry - pts[-1][1]) > 0.05:
            pts.append([rx, ry])

    # Track end of previous edge to ensure consistent ordering when fallback edges() is used
    prev_end: tuple[float, float] | None = None
    for edge in edges:
        try:
            elen = float(edge.length)
        except Exception:
            elen = 0.0
        if elen < 0.02:
            continue
        try:
            is_line = edge.geom_type == bd.GeomType.LINE
        except Exception:
            is_line = False

        if is_line:
            n_samples = 2
        else:
            n_samples = max(8, min(64, int(math.ceil(elen / max(0.4, max_seg_mm))) + 1))

        edge_pts: list[tuple[float, float]] = []
        for i in range(n_samples):
            t = i / max(1, n_samples - 1)
            try:
                p = edge.position_at(t)
                edge_pts.append((float(p.X), float(p.Y)))
            except Exception:
                continue

        if not edge_pts:
            continue

        if prev_end is not None and len(edge_pts) >= 2:
            d_start = math.hypot(edge_pts[0][0] - prev_end[0], edge_pts[0][1] - prev_end[1])
            d_end = math.hypot(edge_pts[-1][0] - prev_end[0], edge_pts[-1][1] - prev_end[1])
            if d_end + 1e-4 < d_start:
                edge_pts.reverse()

        for ex, ey in edge_pts:
            _push(ex, ey)
        prev_end = edge_pts[-1]

    if len(pts) >= 2 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) <= 0.08:
        pts.pop()

    if len(pts) < 3:
        return []
    return pts


def _faces_to_sketch_entities(faces: list[bd.Face], id_prefix: str = "bool") -> list[dict[str, Any]]:
    entities: list[dict[str, Any]] = []
    valid = sorted(
        [f for f in faces if float(f.area) > 0.05],
        key=lambda f: float(f.area),
        reverse=True,
    )
    for idx, face in enumerate(valid):
        try:
            ow = face.outer_wire()
            outer_pts = _wire_to_points(ow)
        except Exception:
            outer_pts = []
        if len(outer_pts) >= 3:
            entities.append(
                {
                    "id": f"{id_prefix}_{idx}",
                    "type": "polygon",
                    "op": "add",
                    "points": outer_pts,
                }
            )
        try:
            inner_wires = list(face.inner_wires())
        except Exception:
            inner_wires = []
        for hidx, iw in enumerate(inner_wires):
            hole_pts = _wire_to_points(iw)
            if len(hole_pts) >= 3:
                entities.append(
                    {
                        "id": f"{id_prefix}_{idx}_h{hidx}",
                        "type": "polygon",
                        "op": "cut",
                        "points": hole_pts,
                    }
                )
    return entities


def run_sketch_boolean(
    entities: list[dict[str, Any]],
    operation: str,
    target_ids: list[str] | None = None,
    click_point: list[float] | None = None,
    material: dict[str, Any] | None = None,
    process: str = "3d_print_fdm",
    apply_tolerance: bool = True,
    kerf_mm: float = 0.15,
) -> dict[str, Any]:
    """Run exact OpenCascade 2D Face Boolean or Power-Trim on sketch entities."""
    op = str(operation or "").lower().strip()
    valid_ops = {"union", "subtract", "intersect", "xor", "trim_region"}
    if op not in valid_ops:
        raise ValueError(f"Phép toán 2D không hợp lệ: '{operation}'. Hỗ trợ: {sorted(valid_ops)}")

    if not entities:
        return {
            "ok": False,
            "operation": op,
            "entities": entities,
            "result_count": 0,
            "message": "Bản phác thảo chưa có hình nào.",
        }

    mat = material or {"density_g_cm3": 1.24, "tolerance_offset_mm": 0.0}
    ent_by_id = {str(e.get("id", "")): e for e in entities if e.get("id")}

    # Partition selected vs untouched preserving target_ids order (target_ids[0] is base for subtract)
    use_subset = False
    if target_ids:
        clean_ids = [str(tid) for tid in target_ids if str(tid) in ent_by_id]
        # Deduplicate preserving order
        seen: set[str] = set()
        ordered_ids: list[str] = []
        for tid in clean_ids:
            if tid not in seen:
                seen.add(tid)
                ordered_ids.append(tid)
        min_needed = 1 if op == "trim_region" else 2
        if len(ordered_ids) >= min_needed:
            use_subset = True
            selected = [ent_by_id[tid] for tid in ordered_ids]
            untouched = [e for e in entities if str(e.get("id", "")) not in seen]

    if not use_subset:
        selected = list(entities)
        untouched = []

    if op != "trim_region" and len(selected) < 2:
        return {
            "ok": False,
            "operation": op,
            "entities": entities,
            "result_count": 0,
            "message": "Cần ít nhất 2 hình 2D để thực hiện phép tổ hợp Boolean.",
        }

    entries: list[tuple[dict[str, Any], Any]] = []
    skipped: list[dict[str, Any]] = []
    for ent in selected:
        sh = _entity_to_shape(ent, mat, process, apply_tolerance, kerf_mm)
        if sh is not None and _shape_faces(sh):
            entries.append((ent, sh))
        else:
            skipped.append(ent)

    if not entries:
        return {
            "ok": False,
            "operation": op,
            "entities": entities,
            "result_count": 0,
            "message": "Không tạo được biên dạng 2D khép kín hợp lệ từ các hình đã chọn.",
        }

    tag = uuid.uuid4().hex[:6]

    if op == "trim_region":
        if not click_point or len(click_point) < 2:
            raise ValueError("Phép trim_region cần tọa độ điểm bấm click_point=[x, y].")
        cx, cy = float(click_point[0]), float(click_point[1])
        with bd.BuildSketch(bd.Plane.XY) as probe_sk:
            with bd.Locations((cx, cy, 0.0)):
                bd.Circle(radius=0.25)
        probe = _combine_faces_shape(_shape_faces(probe_sk.sketch))

        hit_entries: list[tuple[dict[str, Any], Any]] = []
        miss_entries: list[tuple[dict[str, Any], Any]] = []
        for ent, sh in entries:
            inter_probe = _safe_intersect(sh, probe)
            if _shape_faces(inter_probe):
                hit_entries.append((ent, sh))
            else:
                miss_entries.append((ent, sh))

        if not hit_entries:
            return {
                "ok": False,
                "operation": op,
                "entities": entities,
                "result_count": 0,
                "message": "Điểm bấm không nằm trên vùng hình nào để cắt (Trim).",
            }

        # Atomic region containing (cx, cy): intersect all hit shapes, then subtract all miss shapes.
        cell: Any = hit_entries[0][1]
        for _, h_sh in hit_entries[1:]:
            cell = _safe_intersect(cell, h_sh)
        for _, m_sh in miss_entries:
            if cell is None:
                break
            cell = _safe_cut(cell, m_sh)

        if cell is None or not _shape_faces(cell):
            return {
                "ok": False,
                "operation": op,
                "entities": entities,
                "result_count": 0,
                "message": "Không xác định được vùng con giao nhau tại điểm bấm.",
            }

        result_entities: list[dict[str, Any]] = [ent for ent, _ in miss_entries]
        for h_idx, (h_ent, h_sh) in enumerate(hit_entries):
            trimmed = _safe_cut(h_sh, cell)
            trimmed_faces = _shape_faces(trimmed)
            if trimmed_faces:
                new_ents = _faces_to_sketch_entities(trimmed_faces, id_prefix=f"trim_{tag}_{h_idx}")
                # Preserve original op if single outer face was a cut hole
                orig_op = h_ent.get("op", "add")
                if orig_op == "cut" and len(new_ents) == 1:
                    new_ents[0]["op"] = "cut"
                result_entities.extend(new_ents)

        msg = (
            "Đã cắt bỏ phần chồng giao nhau ở giữa."
            if len(hit_entries) >= 2
            else "Đã cắt bỏ phần thừa ngoài vùng giao (Trim)."
        )
        return {
            "ok": True,
            "operation": op,
            "entities": untouched + skipped + result_entities,
            "result_count": len(result_entities),
            "message": msg,
        }

    # Standard Boolean ops require at least 2 valid closed shapes
    if len(entries) < 2:
        return {
            "ok": False,
            "operation": op,
            "entities": entities,
            "result_count": 0,
            "message": "Cần ít nhất 2 hình 2D khép kín hợp lệ để chạy Boolean.",
        }

    shapes = [sh for _, sh in entries]

    if op == "union":
        acc: Any = shapes[0]
        for s in shapes[1:]:
            acc = _safe_fuse(acc, s)
        op_label = "Hợp biên (Union)"
    elif op == "subtract":
        acc = shapes[0]
        for s in shapes[1:]:
            acc = _safe_cut(acc, s)
        op_label = "Cắt hiệu (Subtract)"
    elif op == "intersect":
        acc = shapes[0]
        for s in shapes[1:]:
            acc = _safe_intersect(acc, s)
        op_label = "Lấy phần giao (Intersect)"
    else:  # xor
        acc = shapes[0]
        for s in shapes[1:]:
            a_only = _safe_cut(acc, s)
            b_only = _safe_cut(s, acc)
            acc = _safe_fuse(a_only, b_only)
        op_label = "Cắt bỏ phần chồng giữa (XOR)"

    out_faces = _shape_faces(acc)
    if not out_faces:
        return {
            "ok": False,
            "operation": op,
            "entities": entities,
            "result_count": 0,
            "message": f"Phép {op_label} tạo kết quả rỗng (hai hình có thể không giao nhau hoặc trùng khít).",
        }

    result_entities = _faces_to_sketch_entities(out_faces, id_prefix=f"{op}_{tag}")
    return {
        "ok": True,
        "operation": op,
        "entities": untouched + skipped + result_entities,
        "result_count": len(result_entities),
        "message": f"Đã thực hiện {op_label} -> tạo {len(result_entities)} biên dạng kín sạch.",
    }
