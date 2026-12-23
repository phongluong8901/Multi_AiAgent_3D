"""Assembly Engine: Mate Connectors, Total CoM, Support Polygon, Interference & PCB Standoffs.

Provides kinematic assembly modeling for multi-robot platforms (2-wheel, 4-wheel,
quadruped, biped) and feeds downstream MuJoCo MJCF and FEA engines.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any


def _cross_2d(o: tuple[float, float], a: tuple[float, float], b: tuple[float, float]) -> float:
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def compute_convex_hull_2d(points: list[tuple[float, float]]) -> list[list[float]]:
    """Monotone chain 2D convex hull for ground support polygon."""
    pts = sorted(set((round(p[0], 3), round(p[1], 3)) for p in points))
    if len(pts) <= 2:
        return [[p[0], p[1]] for p in pts]

    lower: list[tuple[float, float]] = []
    for p in pts:
        while len(lower) >= 2 and _cross_2d(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)

    upper: list[tuple[float, float]] = []
    for p in reversed(pts):
        while len(upper) >= 2 and _cross_2d(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)

    hull = lower[:-1] + upper[:-1]
    return [[p[0], p[1]] for p in hull]


def _point_to_segment_dist(
    px: float, py: float, x1: float, y1: float, x2: float, y2: float
) -> float:
    dx, dy = x2 - x1, y2 - y1
    seg_len_sq = dx * dx + dy * dy
    if seg_len_sq <= 1e-9:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / seg_len_sq))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def compute_stability_margin(
    com_xy: tuple[float, float], hull: list[list[float]]
) -> tuple[bool, float]:
    """Return (is_inside_support_polygon, signed_margin_mm)."""
    n = len(hull)
    if n == 0:
        return False, 0.0
    if n == 1:
        return False, -round(math.hypot(com_xy[0] - hull[0][0], com_xy[1] - hull[0][1]), 3)
    if n == 2:
        d = _point_to_segment_dist(
            com_xy[0], com_xy[1], hull[0][0], hull[0][1], hull[1][0], hull[1][1]
        )
        return d < 5.0, round(5.0 - d, 3)

    inside = True
    min_edge_dist = float("inf")
    for i in range(n):
        p1 = hull[i]
        p2 = hull[(i + 1) % n]
        cross = _cross_2d((p1[0], p1[1]), (p2[0], p2[1]), com_xy)
        if cross < -1e-6:
            inside = False
        d = _point_to_segment_dist(com_xy[0], com_xy[1], p1[0], p1[1], p2[0], p2[1])
        min_edge_dist = min(min_edge_dist, d)

    signed = min_edge_dist if inside else -min_edge_dist
    return inside, round(signed, 3)


def analyze_assembly(
    assembly: dict[str, Any],
    hardware_registry: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compute Total CoM, Support Polygon, Joint Summary, and Static Interference."""
    registry = hardware_registry or {}
    parts = assembly.get("parts", [])
    mates = assembly.get("mates", [])

    total_mass_kg = 0.0
    weighted_com = [0.0, 0.0, 0.0]
    total_heat_w = 0.0
    support_points: list[tuple[float, float]] = []
    bboxes: list[dict[str, Any]] = []
    enriched_parts: list[dict[str, Any]] = []

    for part in parts:
        part_id = part["id"]
        hw_ref = part.get("hardware_id")
        hw = registry.get(hw_ref, {}) if hw_ref else {}

        pos = [float(x) for x in part.get("pos_mm", [0.0, 0.0, 0.0])]
        dims_src = part.get("dimensions_mm") or hw.get("dimensions_mm") or {
            "length": 40.0,
            "width": 40.0,
            "height": 20.0,
        }
        lx = float(dims_src.get("length", 40.0))
        ly = float(dims_src.get("width", 40.0))
        lz = float(dims_src.get("height", 20.0))

        mass_kg = float(
            part.get("mass_kg", hw.get("physics", {}).get("mass_kg", 0.05))
        )
        local_com = part.get("local_com_mm", hw.get("physics", {}).get("com_mm", [0.0, 0.0, 0.0]))
        world_com = [pos[i] + float(local_com[i]) for i in range(3)]

        total_mass_kg += mass_kg
        for i in range(3):
            weighted_com[i] += mass_kg * world_com[i]

        heat_w = float(
            part.get(
                "heat_dissipation_w",
                hw.get("electrical_thermal", {}).get("heat_dissipation_w", 0.0),
            )
        )
        total_heat_w += heat_w

        role = part.get("role", hw.get("category", "structure"))
        is_ground_contact = bool(
            part.get("ground_contact", role in ("wheel", "foot", "pad"))
        )
        if is_ground_contact:
            support_points.append((pos[0], pos[1]))

        bmin = [pos[0] - lx / 2.0, pos[1] - ly / 2.0, pos[2] - lz / 2.0]
        bmax = [pos[0] + lx / 2.0, pos[1] + ly / 2.0, pos[2] + lz / 2.0]
        bboxes.append(
            {
                "id": part_id,
                "name": part.get("name", part_id),
                "min": bmin,
                "max": bmax,
            }
        )

        enriched_parts.append(
            {
                **part,
                "name": part.get("name", hw.get("name", part_id)),
                "role": role,
                "pos_mm": pos,
                "dimensions_mm": {"length": lx, "width": ly, "height": lz},
                "mass_kg": round(mass_kg, 5),
                "world_com_mm": [round(c, 3) for c in world_com],
                "heat_dissipation_w": heat_w,
                "ground_contact": is_ground_contact,
            }
        )

    if total_mass_kg > 1e-9:
        total_com = [round(c / total_mass_kg, 3) for c in weighted_com]
    else:
        total_com = [0.0, 0.0, 0.0]

    # If no explicit ground contacts, use lowest parts as fallback support points
    if not support_points and enriched_parts:
        min_z = min(p["pos_mm"][2] for p in enriched_parts)
        for p in enriched_parts:
            if p["pos_mm"][2] <= min_z + 15.0:
                support_points.append((p["pos_mm"][0], p["pos_mm"][1]))

    support_hull = compute_convex_hull_2d(support_points)
    is_stable, margin_mm = compute_stability_margin((total_com[0], total_com[1]), support_hull)

    # Static interference check (ignore explicitly mated pairs with tolerance 0.5mm)
    mated_pairs = {
        tuple(sorted((m.get("parent", ""), m.get("child", "")))) for m in mates
    }
    interferences: list[dict[str, Any]] = []
    clearance_tol = 0.5
    for i in range(len(bboxes)):
        for j in range(i + 1, len(bboxes)):
            a, b = bboxes[i], bboxes[j]
            pair_key = tuple(sorted((a["id"], b["id"])))
            if pair_key in mated_pairs:
                continue
            ov_x = min(a["max"][0], b["max"][0]) - max(a["min"][0], b["min"][0]) - clearance_tol
            ov_y = min(a["max"][1], b["max"][1]) - max(a["min"][1], b["min"][1]) - clearance_tol
            ov_z = min(a["max"][2], b["max"][2]) - max(a["min"][2], b["min"][2]) - clearance_tol
            if ov_x > 0 and ov_y > 0 and ov_z > 0:
                interferences.append(
                    {
                        "part_a": a["id"],
                        "part_b": b["id"],
                        "overlap_mm": [round(ov_x, 2), round(ov_y, 2), round(ov_z, 2)],
                        "overlap_volume_mm3": round(ov_x * ov_y * ov_z, 2),
                    }
                )

    return {
        "name": assembly.get("name", "Untitled Assembly"),
        "robot_type": assembly.get("robot_type", "custom"),
        "total_mass_kg": round(total_mass_kg, 5),
        "total_mass_g": round(total_mass_kg * 1000.0, 2),
        "total_com_mm": total_com,
        "com_ground_projection_mm": [total_com[0], total_com[1], 0.0],
        "support_polygon_mm": support_hull,
        "static_stability": {
            "is_stable": is_stable,
            "margin_mm": margin_mm,
        },
        "total_heat_dissipation_w": round(total_heat_w, 2),
        "interference_count": len(interferences),
        "interferences": interferences,
        "parts": enriched_parts,
        "mates": mates,
    }


def generate_pcb_standoffs(
    pcb_manifest: dict[str, Any],
    base_z_mm: float = 0.0,
    standoff_height_mm: float = 6.0,
    outer_diameter_mm: float = 6.0,
    hole_tolerance_mm: float = 0.2,
) -> dict[str, Any]:
    """Auto-generate standoff locations and fastener specs from a PCB's mate_connectors."""
    standoffs: list[dict[str, Any]] = []
    for mc in pcb_manifest.get("mate_connectors", []):
        if "hole" in mc.get("name", "").lower() or "screw" in mc:
            screw = mc.get("screw", "M2.5")
            nominal_d = 2.5 if "2.5" in screw else (3.0 if "3" in screw else 2.0)
            pos = mc.get("pos_mm", [0.0, 0.0, 0.0])
            standoffs.append(
                {
                    "name": f"standoff_{mc['name']}",
                    "pos_mm": [
                        round(float(pos[0]), 3),
                        round(float(pos[1]), 3),
                        round(base_z_mm + standoff_height_mm / 2.0, 3),
                    ],
                    "height_mm": standoff_height_mm,
                    "outer_diameter_mm": outer_diameter_mm,
                    "pilot_hole_diameter_mm": round(nominal_d - 0.3 + hole_tolerance_mm, 3),
                    "screw": screw,
                }
            )
    return {
        "pcb_id": pcb_manifest.get("id", "unknown_pcb"),
        "pcb_name": pcb_manifest.get("name", "PCB"),
        "count": len(standoffs),
        "standoffs": standoffs,
    }


def load_robot_templates(templates_dir: Path) -> dict[str, dict[str, Any]]:
    """Load all robot template JSON definitions from `plugins/templates/`."""
    templates: dict[str, dict[str, Any]] = {}
    if not templates_dir.exists():
        return templates
    for path in sorted(templates_dir.glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            tid = data.get("id") or path.stem
            data["id"] = tid
            templates[tid] = data
        except (OSError, json.JSONDecodeError):
            continue
    return templates


def _rodrigues_rotate(
    vec: list[float], axis: list[float], angle_rad: float
) -> list[float]:
    """Rotate 3D vector `vec` around unit `axis` by `angle_rad` using Rodrigues formula."""
    ax, ay, az = axis
    nlen = math.sqrt(ax * ax + ay * ay + az * az) or 1.0
    kx, ky, kz = ax / nlen, ay / nlen, az / nlen
    ca = math.cos(angle_rad)
    sa = math.sin(angle_rad)
    vx, vy, vz = vec
    dot = kx * vx + ky * vy + kz * vz
    cx = ky * vz - kz * vy
    cy = kz * vx - kx * vz
    cz = kx * vy - ky * vx
    return [
        vx * ca + cx * sa + kx * dot * (1.0 - ca),
        vy * ca + cy * sa + ky * dot * (1.0 - ca),
        vz * ca + cz * sa + kz * dot * (1.0 - ca),
    ]


def solve_assembly_mates(
    parts: list[dict[str, Any]],
    mates: list[dict[str, Any]],
    max_iters: int = 24,
) -> dict[str, Any]:
    """Multi-constraint Gauss-Seidel kinematic mate solver (SolidWorks-style).

    Supports:
      - `coincident`: flush faces along `axis` (X/Y/Z) with optional `offset_mm`
      - `concentric`: align two perpendicular coordinates to parent centerline
      - `distance`: enforce exact spacing `distance_mm` along `axis`
      - `revolute`: rotate child around parent `anchor_mm` + `axis` by `angle_deg`
    """
    if not parts:
        return {
            "solved_parts": [],
            "residual_mm": 0.0,
            "iterations": 0,
            "over_constrained": False,
            "conflicts": [],
            "estimated_dof": 0,
            "mate_count": 0,
        }

    # Build working copies indexed by uid / id
    part_map: dict[str, dict[str, Any]] = {}
    order: list[str] = []
    for idx, p in enumerate(parts):
        pid = str(p.get("uid") or p.get("id") or f"part_{idx}")
        pos = p.get("pos_mm") or [0.0, 0.0, 0.0]
        rot = p.get("rot_deg") or [0.0, 0.0, 0.0]
        dims = p.get("dimensions_mm") or {}
        part_map[pid] = {
            **p,
            "_id": pid,
            "pos_mm": [float(pos[0]), float(pos[1]), float(pos[2])],
            "rot_deg": [float(rot[0]), float(rot[1]), float(rot[2])],
            "_dims": [
                float(dims.get("length", 40.0)),
                float(dims.get("width", 40.0)),
                float(dims.get("height", 20.0)),
            ],
            "_grounded": bool(p.get("grounded", False)),
        }
        order.append(pid)

    # First part is implicitly grounded if none explicitly marked
    if not any(v["_grounded"] for v in part_map.values()):
        part_map[order[0]]["_grounded"] = True

    axis_vec_map = {"X": [1.0, 0.0, 0.0], "Y": [0.0, 1.0, 0.0], "Z": [0.0, 0.0, 1.0]}
    axis_idx_map = {"X": 0, "Y": 1, "Z": 2}

    dof_removed = 0
    conflicts: list[dict[str, Any]] = []
    residual = 0.0
    iters_done = 0

    for it in range(max(1, min(60, int(max_iters)))):
        iters_done = it + 1
        max_err = 0.0
        for m in mates:
            p_id = str(m.get("parentUid") or m.get("parent") or "")
            c_id = str(m.get("childUid") or m.get("child") or "")
            if p_id not in part_map or c_id not in part_map or p_id == c_id:
                continue
            parent = part_map[p_id]
            child = part_map[c_id]
            kind = str(m.get("kind") or "coincident").lower().strip()
            axis_name = str(m.get("axis") or "Z").upper().strip()
            a_idx = axis_idx_map.get(axis_name, 2)
            p_pos = parent["pos_mm"]
            c_pos = child["pos_mm"]
            p_dim = parent["_dims"]
            c_dim = child["_dims"]

            if kind in ("coincident", "rigid"):
                off = float(m.get("offset_mm", 0.0))
                target = p_pos[a_idx] + (p_dim[a_idx] + c_dim[a_idx]) * 0.5 + off
                err = abs(target - c_pos[a_idx])
                max_err = max(max_err, err)
                if not child["_grounded"]:
                    c_pos[a_idx] = target
                elif not parent["_grounded"]:
                    parent["pos_mm"][a_idx] -= (target - c_pos[a_idx])

            elif kind == "concentric":
                for k in range(3):
                    if k == a_idx:
                        continue
                    err = abs(p_pos[k] - c_pos[k])
                    max_err = max(max_err, err)
                    if not child["_grounded"]:
                        c_pos[k] = p_pos[k]
                    elif not parent["_grounded"]:
                        parent["pos_mm"][k] = c_pos[k]

            elif kind == "distance":
                dist = float(m.get("distance_mm", 10.0))
                target = p_pos[a_idx] + dist
                err = abs(target - c_pos[a_idx])
                max_err = max(max_err, err)
                if not child["_grounded"]:
                    c_pos[a_idx] = target
                elif not parent["_grounded"]:
                    parent["pos_mm"][a_idx] = c_pos[a_idx] - dist

            elif kind == "revolute":
                ang_deg = float(m.get("angle_deg", m.get("angleDeg", 0.0)))
                anchor = m.get("anchor_mm") or p_pos
                if len(anchor) >= 3 and not child["_grounded"]:
                    rel = [c_pos[k] - float(anchor[k]) for k in range(3)]
                    if it == 0:
                        rot_rel = _rodrigues_rotate(rel, axis_vec_map.get(axis_name, [0.0, 0.0, 1.0]), math.radians(ang_deg))
                        child["pos_mm"] = [float(anchor[k]) + rot_rel[k] for k in range(3)]
                        child["rot_deg"][a_idx] = float(m.get("baseRotDeg", [0.0, 0.0, 0.0])[a_idx]) + ang_deg

        residual = round(max_err, 4)
        if max_err < 1e-3 and it >= 1:
            break

    # Count DOF removed & detect conflicting same-axis mates on same child
    axis_locks: dict[tuple[str, str], list[str]] = {}
    for m in mates:
        c_id = str(m.get("childUid") or m.get("child") or "")
        kind = str(m.get("kind") or "coincident").lower().strip()
        axis_name = str(m.get("axis") or "Z").upper().strip()
        if kind == "rigid":
            dof_removed += 6
        elif kind == "revolute":
            dof_removed += 5
        elif kind == "concentric":
            dof_removed += 4
        else:
            dof_removed += 1
            axis_locks.setdefault((c_id, axis_name), []).append(kind)

    for (c_id, axis_name), kinds in axis_locks.items():
        if len(kinds) >= 2 and residual > 0.05:
            conflicts.append({
                "child": c_id,
                "axis": axis_name,
                "kinds": kinds,
                "message": f"Chi tiết '{c_id}' bị khóa quá mức trên trục {axis_name} ({', '.join(kinds)}) — sai số dư {residual:.3f} mm.",
            })

    total_possible_dof = max(0, (len(order) - 1) * 6)
    estimated_dof = max(0, total_possible_dof - dof_removed)

    solved_parts = []
    for pid in order:
        item = part_map[pid]
        solved_parts.append({
            "uid": pid,
            "pos_mm": [round(x, 3) for x in item["pos_mm"]],
            "rot_deg": [round(x, 2) for x in item["rot_deg"]],
            "grounded": item["_grounded"],
        })

    return {
        "solved_parts": solved_parts,
        "residual_mm": residual,
        "iterations": iters_done,
        "over_constrained": len(conflicts) > 0,
        "conflicts": conflicts,
        "estimated_dof": estimated_dof,
        "mate_count": len(mates),
    }
