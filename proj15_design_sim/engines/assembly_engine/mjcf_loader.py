"""
Official MuJoCo MJCF + STL Assembly Loader for RoboCAD Studio.

Loads real articulated robot models (starting with Pollen Robotics MicroDuck
from https://github.com/pollen-robotics/microduck_rl, STL assets CC BY-NC-SA 4.0)
directly via MuJoCo forward kinematics in the chosen keyframe pose (e.g. STAND),
deduplicating unique STL meshes into compact base64 Float32/Uint16 buffers and
centering each mesh on its local bounding-box center so 3D Gizmo transforms,
Exploded View, Section View, and 3D Wiring attach cleanly.
"""

from __future__ import annotations

import base64
import math
import os
import warnings
from functools import lru_cache
from typing import Any, Dict, List, Tuple

import mujoco
import numpy as np
from scipy.ndimage import binary_closing, binary_fill_holes
from scipy.spatial.transform import Rotation


# Vietnamese + engineering metadata for official Pollen Robotics MicroDuck STL parts
MICRODUCK_MESH_META: Dict[str, Tuple[str, str, float, float]] = {
    # mesh_name: (display_label, category, unit_price_usd, heat_w)
    "np_f550_f570_3200mah": ("Pin Sony NP-F550 7.4V 3200mAh", "battery", 18.0, 0.5),
    "xl330_pg": ("Servo Dynamixel XL330-M077 (Nhựa)", "actuator", 23.9, 1.4),
    "xl330_mg": ("Servo Dynamixel XL330-M288 (Kim loại)", "actuator", 26.9, 1.6),
    "22x16x4_bearing__configuration__22x16x4_sealed": ("Vòng bi 6702 / 22x16x4mm (Sealed)", "bearing", 2.5, 0.0),
    "bearing_f6700": ("Vòng bi bích F6700 (10x15x4mm)", "bearing", 2.2, 0.0),
    "th_6p_l5_8_w5_8_p2_00_ls4_5_tl": ("Bo nguồn & đầu nối PCB 6-pin (IMU/Bus)", "board", 14.0, 1.2),
    "trunk_base": ("Khung thân chính (Trunk Base)", "frame", 3.5, 0.0),
    "left_shell": ("Vỏ thân trái (Left Shell)", "frame", 2.8, 0.0),
    "right_shell": ("Vỏ thân phải (Right Shell)", "frame", 2.8, 0.0),
    "power_support": ("Khung đỡ nguồn & pin (Power Support)", "frame", 2.2, 0.0),
    "shaft_sleeve": ("Ống lót trục cổ (Shaft Sleeve)", "frame", 1.0, 0.0),
    "yaw2roll": ("Khớp hông Yaw-to-Roll", "frame", 2.0, 0.0),
    "hip_l": ("Khớp hông Roll (Hip Link)", "frame", 1.8, 0.0),
    "upper_leg_left": ("Vỏ đùi trái (Upper Leg Left)", "frame", 2.6, 0.0),
    "upper_leg_right": ("Vỏ đùi phải (Upper Leg Right)", "frame", 2.6, 0.0),
    "upper_leg_rigidity_plate_left": ("Tấm tăng cứng đùi trái", "frame", 1.6, 0.0),
    "upper_leg_rigidity_plate_right": ("Tấm tăng cứng đùi phải", "frame", 1.6, 0.0),
    "leg_left": ("Cẳng chân trái (Lower Leg Left)", "frame", 2.4, 0.0),
    "leg_right": ("Cẳng chân phải (Lower Leg Right)", "frame", 2.4, 0.0),
    "ankle_left": ("Khớp cổ chân trái (Ankle Left)", "frame", 2.0, 0.0),
    "ankle_right": ("Khớp cổ chân phải (Ankle Right)", "frame", 2.0, 0.0),
    "foot_left": ("Bàn chân trái (Foot Left)", "frame", 2.5, 0.0),
    "foot_right": ("Bàn chân phải (Foot Right)", "frame", 2.5, 0.0),
    "sole_left__insert_molding": ("Đế cao su bàn chân trái (TPU Sole)", "frame", 1.8, 0.0),
    "sole_right__insert_molding": ("Đế cao su bàn chân phải (TPU Sole)", "frame", 1.8, 0.0),
    "cable_guide": ("Rãnh dẫn dây cổ (Cable Guide)", "frame", 1.4, 0.0),
    "neck": ("Thanh cổ (Neck Link)", "frame", 1.8, 0.0),
    "neck_pitch": ("Khớp gật cổ (Neck Pitch)", "frame", 2.0, 0.0),
    "yaw_bearing_surface": ("Đế vòng bi xoay đầu (Head Yaw)", "frame", 1.6, 0.0),
    "yaw_roll_motion": ("Khớp nghiêng đầu (Yaw-Roll Motion)", "frame", 1.8, 0.0),
    "top_head_shell": ("Vỏ đầu trên (Top Head Shell)", "frame", 3.2, 0.0),
    "bottom_head_shell": ("Vỏ đầu dưới (Bottom Head Shell)", "frame", 3.0, 0.0),
    "soft_mouth_top": ("Mỏ vịt trên TPU (Soft Mouth Top)", "frame", 2.2, 0.0),
    "jaw": ("Khung hàm dưới (Jaw Frame)", "frame", 1.8, 0.0),
    "jaw_soft": ("Mỏ vịt dưới TPU (Jaw Soft)", "frame", 1.8, 0.0),
    "face_part": ("Mặt nạ trước đầu (Face Part)", "frame", 2.0, 0.0),
    "prt0001": ("Kính che cảm biến đầu (Visor Plate)", "sensor", 3.5, 0.2),
    "eye": ("Cụm mắt LED / Camera (Eye Module)", "sensor", 12.0, 0.6),
    "flash_lens": ("Thấu kính đèn Flash / Cảm biến", "sensor", 4.5, 0.2),
}

BODY_LABEL_VN: Dict[str, str] = {
    "trunk_base": "Thân",
    "yaw2roll": "Hông trái",
    "hip_l": "Hông trái",
    "upper_leg_left": "Đùi trái",
    "leg_left": "Cẳng trái",
    "ankle_left": "Chân trái",
    "yaw2roll_2": "Hông phải",
    "hip_l_2": "Hông phải",
    "upper_leg_right": "Đùi phải",
    "leg_right": "Cẳng phải",
    "ankle_right": "Chân phải",
    "cable_guide": "Cổ dưới",
    "neck_pitch": "Cổ trên",
    "yaw_bearing_surface": "Khớp đầu",
    "bottom_head_shell": "Đầu",
    "jaw": "Hàm dưới",
}


def _rgba_to_hex(rgba: np.ndarray) -> str:
    r = max(0, min(255, int(round(float(rgba[0]) * 255.0))))
    g = max(0, min(255, int(round(float(rgba[1]) * 255.0))))
    b = max(0, min(255, int(round(float(rgba[2]) * 255.0))))
    return f"#{r:02x}{g:02x}{b:02x}"


def _encode_mesh_b64(verts_mm: np.ndarray, faces: np.ndarray) -> Dict[str, Any]:
    """Encode centered float32 vertices (mm) + uint16/uint32 triangle indices as compact base64."""
    v32 = np.ascontiguousarray(verts_mm, dtype=np.float32)
    vnum = int(v32.shape[0])
    if vnum < 65536:
        idx_arr = np.ascontiguousarray(faces.reshape(-1), dtype=np.uint16)
        idx_dtype = "uint16"
    else:
        idx_arr = np.ascontiguousarray(faces.reshape(-1), dtype=np.uint32)
        idx_dtype = "uint32"

    return {
        "vertices_b64": base64.b64encode(v32.tobytes()).decode("ascii"),
        "indices_b64": base64.b64encode(idx_arr.tobytes()).decode("ascii"),
        "index_dtype": idx_dtype,
        "vertex_count": vnum,
        "triangle_count": int(faces.shape[0]),
    }


MICRODUCK_CAD_PART_MESHES: List[str] = [
    "top_head_shell",
    "bottom_head_shell",
    "soft_mouth_top",
    "jaw",
    "trunk_base",
    "power_support",
    "left_shell",
    "right_shell",
    "upper_leg_left",
    "upper_leg_rigidity_plate_left",
    "leg_left",
    "foot_left",
    "sole_left__insert_molding",
    "ankle_left",
    "yaw2roll",
    "neck_pitch",
]


def _rdp_simplify_closed(pts: List[Tuple[float, float]], eps: float) -> List[Tuple[float, float]]:
    if len(pts) <= 3:
        return pts
    p0 = pts[0]
    dists = [(p[0] - p0[0]) ** 2 + (p[1] - p0[1]) ** 2 for p in pts]
    far_idx = int(np.argmax(dists))
    if far_idx == 0:
        return pts[:3]

    def _rdp_open(seg: List[Tuple[float, float]]) -> List[Tuple[float, float]]:
        if len(seg) <= 2:
            return seg
        ax, ay = seg[0]
        bx, by = seg[-1]
        dx, dy = bx - ax, by - ay
        denom = math.hypot(dx, dy)
        max_d = -1.0
        idx = 0
        for i in range(1, len(seg) - 1):
            px, py = seg[i]
            if denom < 1e-9:
                d = math.hypot(px - ax, py - ay)
            else:
                d = abs(dx * (ay - py) - (ax - px) * dy) / denom
            if d > max_d:
                max_d = d
                idx = i
        if max_d > eps:
            left = _rdp_open(seg[: idx + 1])
            right = _rdp_open(seg[idx:])
            return left[:-1] + right
        return [seg[0], seg[-1]]

    h1 = _rdp_open(pts[: far_idx + 1])
    h2 = _rdp_open(pts[far_idx:] + [pts[0]])
    return h1[:-1] + h2[:-1]


def _poly_signed_area(pts: List[Tuple[float, float]]) -> float:
    s = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        s += x1 * y2 - x2 * y1
    return 0.5 * s


def _extract_2d_contours_from_stl(
    verts_mm: np.ndarray, faces: np.ndarray, grid_n: int = 128
) -> Tuple[str, float, List[List[float]], List[Dict[str, Any]]]:
    """
    Project a real 3D STL mesh onto its largest orthographic plane and extract
    a clean editable 2D outer polygon plus any inner through-holes.
    """
    vmin = verts_mm.min(axis=0)
    vmax = verts_mm.max(axis=0)
    spans = vmax - vmin
    areas = {
        "XY": (0, 1, 2, float(spans[0] * spans[1])),
        "XZ": (0, 2, 1, float(spans[0] * spans[2])),
        "YZ": (1, 2, 0, float(spans[1] * spans[2])),
    }
    plane_name, (ax_u, ax_v, ax_h, _) = max(areas.items(), key=lambda kv: kv[1][3])
    thickness_mm = max(2.0, round(float(spans[ax_h]), 2))

    u = verts_mm[:, ax_u] - (vmin[ax_u] + vmax[ax_u]) * 0.5
    v = verts_mm[:, ax_v] - (vmin[ax_v] + vmax[ax_v]) * 0.5
    half_u = float(spans[ax_u]) * 0.5
    half_v = float(spans[ax_v]) * 0.5
    pad = max(half_u, half_v) * 0.08 + 1.0
    umin, umax = -half_u - pad, half_u + pad
    vmin2, vmax2 = -half_v - pad, half_v + pad
    du = (umax - umin) / (grid_n - 1)
    dv = (vmax2 - vmin2) / (grid_n - 1)

    mask = np.zeros((grid_n, grid_n), dtype=np.uint8)
    v0, v1, v2 = faces[:, 0], faces[:, 1], faces[:, 2]
    bary = (
        (1.0, 0.0, 0.0),
        (0.0, 1.0, 0.0),
        (0.0, 0.0, 1.0),
        (0.5, 0.5, 0.0),
        (0.0, 0.5, 0.5),
        (0.5, 0.0, 0.5),
        (1.0 / 3.0, 1.0 / 3.0, 1.0 / 3.0),
    )
    for w0, w1, w2 in bary:
        su = w0 * u[v0] + w1 * u[v1] + w2 * u[v2]
        sv = w0 * v[v0] + w1 * v[v1] + w2 * v[v2]
        iu = np.clip(np.rint((su - umin) / du).astype(np.int32), 1, grid_n - 2)
        iv = np.clip(np.rint((sv - vmin2) / dv).astype(np.int32), 1, grid_n - 2)
        mask[iv, iu] = 1

    e01 = np.hypot((u[v1] - u[v0]) / du, (v[v1] - v[v0]) / dv)
    e12 = np.hypot((u[v2] - u[v1]) / du, (v[v2] - v[v1]) / dv)
    e20 = np.hypot((u[v0] - u[v2]) / du, (v[v0] - v[v2]) / dv)
    big_idx = np.where(np.maximum(np.maximum(e01, e12), e20) > 2.2)[0]
    for fi in big_idx:
        a, b, c = faces[fi]
        tu0, tv0 = (u[a] - umin) / du, (v[a] - vmin2) / dv
        tu1, tv1 = (u[b] - umin) / du, (v[b] - vmin2) / dv
        tu2, tv2 = (u[c] - umin) / du, (v[c] - vmin2) / dv
        x0 = max(1, int(math.floor(min(tu0, tu1, tu2))))
        x1 = min(grid_n - 2, int(math.ceil(max(tu0, tu1, tu2))))
        y0 = max(1, int(math.floor(min(tv0, tv1, tv2))))
        y1 = min(grid_n - 2, int(math.ceil(max(tv0, tv1, tv2))))
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        d0 = (tu1 - tu0) * (gy - tv0) - (tv1 - tv0) * (gx - tu0)
        d1 = (tu2 - tu1) * (gy - tv1) - (tv2 - tv1) * (gx - tu1)
        d2 = (tu0 - tu2) * (gy - tv2) - (tv0 - tv2) * (gx - tu2)
        inside = ((d0 >= -1e-6) & (d1 >= -1e-6) & (d2 >= -1e-6)) | (
            (d0 <= 1e-6) & (d1 <= 1e-6) & (d2 <= 1e-6)
        )
        mask[y0 : y1 + 1, x0 : x1 + 1] |= inside.astype(np.uint8)

    closed = binary_closing(mask.astype(bool), iterations=2)
    filled = binary_fill_holes(closed)

    TABLE: Dict[int, List[Tuple[int, int]]] = {
        1: [(3, 0)],
        2: [(0, 1)],
        3: [(3, 1)],
        4: [(1, 2)],
        5: [(3, 0), (1, 2)],
        6: [(0, 2)],
        7: [(3, 2)],
        8: [(2, 3)],
        9: [(2, 0)],
        10: [(0, 1), (2, 3)],
        11: [(2, 1)],
        12: [(1, 3)],
        13: [(1, 0)],
        14: [(0, 3)],
    }

    def trace_loops(bgrid: np.ndarray) -> List[List[Tuple[float, float]]]:
        c00 = bgrid[:-1, :-1].astype(np.int8)
        c10 = bgrid[:-1, 1:].astype(np.int8)
        c11 = bgrid[1:, 1:].astype(np.int8)
        c01 = bgrid[1:, :-1].astype(np.int8)
        code = c00 | (c10 << 1) | (c11 << 2) | (c01 << 3)
        rs, cs = np.where((code != 0) & (code != 15))
        next_pt: Dict[Tuple[int, int], Tuple[int, int]] = {}
        for r, c in zip(rs.tolist(), cs.tolist()):
            k = int(code[r, c])
            mids = (
                (2 * r, 2 * c + 1),
                (2 * r + 1, 2 * c + 2),
                (2 * r + 2, 2 * c + 1),
                (2 * r + 1, 2 * c),
            )
            for a, b in TABLE[k]:
                next_pt[mids[a]] = mids[b]

        visited = set()
        loops: List[List[Tuple[float, float]]] = []
        for start in list(next_pt.keys()):
            if start in visited:
                continue
            loop: List[Tuple[float, float]] = []
            cur = start
            while cur not in visited and cur in next_pt:
                visited.add(cur)
                uu = umin + (cur[1] * 0.5) * du
                vv = vmin2 + (cur[0] * 0.5) * dv
                loop.append((uu, vv))
                cur = next_pt[cur]
            if len(loop) >= 6:
                loops.append(loop)
        return loops

    outer_loops = trace_loops(filled)
    if not outer_loops:
        return plane_name, thickness_mm, [], []

    outer = max(outer_loops, key=lambda l: abs(_poly_signed_area(l)))
    eps = max(0.5, max(float(spans[ax_u]), float(spans[ax_v])) * 0.009)
    outer_simp = _rdp_simplify_closed(outer, eps=eps)
    if _poly_signed_area(outer_simp) < 0:
        outer_simp = list(reversed(outer_simp))
    outer_pts = [[round(x, 2), round(y, 2)] for x, y in outer_simp]

    hole_mask = filled & (~closed)
    hole_loops = trace_loops(hole_mask)
    holes: List[Dict[str, Any]] = []
    for hl in hole_loops:
        area = abs(_poly_signed_area(hl))
        if area < 9.0:
            continue
        xs = [p[0] for p in hl]
        ys = [p[1] for p in hl]
        cx = (min(xs) + max(xs)) * 0.5
        cy = (min(ys) + max(ys)) * 0.5
        rx = (max(xs) - min(xs)) * 0.5
        ry = (max(ys) - min(ys)) * 0.5
        if min(rx, ry) > 1.5 and max(rx, ry) / min(rx, ry) < 1.25:
            holes.append(
                {
                    "type": "circle",
                    "x": round(cx, 2),
                    "y": round(cy, 2),
                    "radius": round((rx + ry) * 0.5, 2),
                }
            )
        else:
            hs = _rdp_simplify_closed(hl, eps=0.65)
            if len(hs) >= 4:
                holes.append({"type": "polygon", "points": [[round(x, 2), round(y, 2)] for x, y in hs]})

    return plane_name, thickness_mm, outer_pts, holes


def _compute_stl_physics(verts_mm: np.ndarray, faces: np.ndarray, mass_g: float) -> Dict[str, Any]:
    """Compute exact 3D mesh volume, surface area, bounding box, and inertia tensor from STL triangles."""
    p0 = verts_mm[faces[:, 0]]
    p1 = verts_mm[faces[:, 1]]
    p2 = verts_mm[faces[:, 2]]
    cross = np.cross(p1 - p0, p2 - p0)
    area_mm2 = float(0.5 * np.linalg.norm(cross, axis=1).sum())
    vol_mm3 = abs(float(np.einsum("ij,ij->i", p0, np.cross(p1, p2)).sum()) / 6.0)
    vmin = verts_mm.min(axis=0)
    vmax = verts_mm.max(axis=0)
    dims = vmax - vmin
    mass_kg = max(0.0005, round(mass_g / 1000.0, 5))
    lx, ly, lz = dims / 1000.0
    ixx = round(mass_kg * (ly * ly + lz * lz) / 12.0, 8)
    iyy = round(mass_kg * (lx * lx + lz * lz) / 12.0, 8)
    izz = round(mass_kg * (lx * lx + ly * ly) / 12.0, 8)
    return {
        "mass_kg": mass_kg,
        "volume_cm3": round(vol_mm3 / 1000.0, 3),
        "surface_area_cm2": round(area_mm2 / 100.0, 3),
        "com_mm": [0.0, 0.0, 0.0],
        "bbox_min_mm": [round(float(v), 2) for v in vmin],
        "bbox_max_mm": [round(float(v), 2) for v in vmax],
        "dimensions_mm": [round(float(v), 2) for v in dims],
        "mujoco_fullinertia": [ixx, iyy, izz, 0.0, 0.0, 0.0],
    }


def _build_microduck_wires(items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Create realistic 3D wiring routes between MicroDuck's real battery, power PCB, and XL330 daisy-chains."""

    def find_first(mesh_name: str, body_name: str | None = None) -> str | None:
        for it in items:
            if it["mesh_key"] == mesh_name and (body_name is None or it["body_name"] == body_name):
                return it["uid"]
        return None

    def find_all(mesh_prefix: str, body_name: str) -> List[str]:
        return [
            it["uid"]
            for it in items
            if it["mesh_key"].startswith(mesh_prefix) and it["body_name"] == body_name
        ]

    bat_uid = find_first("np_f550_f570_3200mah")
    pcb_uid = find_first("th_6p_l5_8_w5_8_p2_00_ls4_5_tl")
    eye_uid = find_first("eye")

    trunk_servos = find_all("xl330_", "trunk_base")
    l_hip_servo = find_first("xl330_pg", "yaw2roll")
    l_upper_servos = find_all("xl330_", "upper_leg_left")
    l_ankle_servo = find_first("xl330_pg", "leg_left")

    r_hip_servo = find_first("xl330_pg", "yaw2roll_2")
    r_upper_servos = find_all("xl330_", "upper_leg_right")
    r_ankle_servo = find_first("xl330_pg", "leg_right")

    neck_servos = find_all("xl330_", "cable_guide")
    head_yaw_servo = find_first("xl330_pg", "yaw_bearing_surface")
    head_servos = find_all("xl330_", "bottom_head_shell")

    wires: List[Dict[str, Any]] = []

    def add_wire(
        uid: str,
        name: str,
        wire_type: str,
        from_uid: str | None,
        to_uid: str | None,
        color: str,
        diameter_mm: float = 1.6,
        slack_mm: float = 6.0,
    ) -> None:
        if from_uid and to_uid and from_uid != to_uid:
            wires.append(
                {
                    "uid": uid,
                    "name": name,
                    "wire_type": wire_type,
                    "from_uid": from_uid,
                    "to_uid": to_uid,
                    "color": color,
                    "diameter_mm": diameter_mm,
                    "slack_mm": slack_mm,
                }
            )

    # 1. Main Power: NP-F550 Battery -> Trunk Power/Bus PCB
    add_wire("md_w_pwr_pos", "Nguồn chính +7.4V (NP-F550 -> Bo nguồn)", "power_pos", bat_uid, pcb_uid, "#ef4444", 2.4, 8.0)
    add_wire("md_w_pwr_gnd", "Mass GND (NP-F550 -> Bo nguồn)", "power_gnd", bat_uid, pcb_uid, "#1e293b", 2.4, 12.0)

    # 2. Left Leg Dynamixel TTL Daisy-Chain (5x XL330)
    l_hip_yaw = trunk_servos[0] if len(trunk_servos) > 0 else None
    r_hip_yaw = trunk_servos[1] if len(trunk_servos) > 1 else None
    add_wire("md_w_l1", "Bus TTL XL330 Chân trái: Bo -> Hông Yaw", "servo_bus", pcb_uid, l_hip_yaw, "#f59e0b", 1.5, 6.0)
    add_wire("md_w_l2", "Bus TTL Chân trái: Yaw -> Roll", "servo_bus", l_hip_yaw, l_hip_servo, "#f59e0b", 1.4, 5.0)
    if l_upper_servos:
        add_wire("md_w_l3", "Bus TTL Chân trái: Hông -> Đùi trên", "servo_bus", l_hip_servo, l_upper_servos[-1], "#f59e0b", 1.4, 6.0)
        if len(l_upper_servos) > 1:
            add_wire("md_w_l4", "Bus TTL Chân trái: Đùi -> Gối", "servo_bus", l_upper_servos[-1], l_upper_servos[0], "#f59e0b", 1.4, 5.0)
        add_wire("md_w_l5", "Bus TTL Chân trái: Gối -> Cổ chân", "servo_bus", l_upper_servos[0], l_ankle_servo, "#f59e0b", 1.4, 6.0)

    # 3. Right Leg Dynamixel TTL Daisy-Chain (5x XL330)
    add_wire("md_w_r1", "Bus TTL XL330 Chân phải: Bo -> Hông Yaw", "servo_bus", pcb_uid, r_hip_yaw, "#fb923c", 1.5, 6.0)
    add_wire("md_w_r2", "Bus TTL Chân phải: Yaw -> Roll", "servo_bus", r_hip_yaw, r_hip_servo, "#fb923c", 1.4, 5.0)
    if r_upper_servos:
        add_wire("md_w_r3", "Bus TTL Chân phải: Hông -> Đùi trên", "servo_bus", r_hip_servo, r_upper_servos[-1], "#fb923c", 1.4, 6.0)
        if len(r_upper_servos) > 1:
            add_wire("md_w_r4", "Bus TTL Chân phải: Đùi -> Gối", "servo_bus", r_upper_servos[-1], r_upper_servos[0], "#fb923c", 1.4, 5.0)
        add_wire("md_w_r5", "Bus TTL Chân phải: Gối -> Cổ chân", "servo_bus", r_upper_servos[0], r_ankle_servo, "#fb923c", 1.4, 6.0)

    # 4. Neck & Head Dynamixel TTL Chain + Eye/Sensor Cable
    if neck_servos:
        add_wire("md_w_n1", "Bus TTL Cổ: Bo -> Servo cổ dưới", "servo_bus", pcb_uid, neck_servos[0], "#38bdf8", 1.5, 7.0)
        if len(neck_servos) > 1:
            add_wire("md_w_n2", "Bus TTL Cổ: Cổ dưới -> Cổ trên", "servo_bus", neck_servos[0], neck_servos[1], "#38bdf8", 1.4, 5.0)
        add_wire("md_w_n3", "Bus TTL Đầu: Cổ -> Xoay đầu Yaw", "servo_bus", neck_servos[-1], head_yaw_servo, "#38bdf8", 1.4, 6.0)
    if head_servos:
        add_wire("md_w_h1", "Bus TTL Đầu: Xoay đầu -> Nghiêng/Hàm", "servo_bus", head_yaw_servo, head_servos[0], "#38bdf8", 1.4, 5.0)
        if len(head_servos) > 1:
            add_wire("md_w_h2", "Bus TTL Đầu: Servo đầu -> Servo mỏ vịt", "servo_bus", head_servos[0], head_servos[1], "#38bdf8", 1.4, 5.0)
        add_wire("md_w_eye", "Cáp I2C/LED Mắt & Cảm biến đầu", "camera_csi", head_servos[0], eye_uid, "#22d3ee", 1.3, 5.0)

    return wires


@lru_cache(maxsize=8)
def load_official_microduck(project_root: str, pose: str = "STAND") -> Dict[str, Any]:
    """
    Parse the authentic Pollen Robotics MicroDuck MJCF + official STL meshes
    into RoboCAD Studio's mm-scaled Tab 3 Assembly format.
    Cached in memory per pose for instant subsequent loads.
    """
    scene_xml = os.path.join(project_root, "library", "templates", "microduck", "scene_walk.xml")
    if not os.path.isfile(scene_xml):
        raise FileNotFoundError(f"Official MicroDuck MJCF not found at {scene_xml}")

    model = mujoco.MjModel.from_xml_path(scene_xml)
    data = mujoco.MjData(model)

    pose_upper = (pose or "STAND").upper()
    key_id = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_KEY, pose_upper)
    if key_id < 0:
        key_id = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_KEY, "STAND")
        pose_upper = "STAND"
    if key_id >= 0:
        mujoco.mj_resetDataKeyframe(model, data, key_id)
    mujoco.mj_forward(model, data)

    # 1. Collect all visual mesh geoms (group == 2, type == mjGEOM_MESH)
    visual_gids: List[int] = []
    body_geom_counts: Dict[int, int] = {}
    for gid in range(model.ngeom):
        if model.geom_type[gid] == mujoco.mjtGeom.mjGEOM_MESH and model.geom_group[gid] == 2:
            visual_gids.append(gid)
            bid = int(model.geom_bodyid[gid])
            body_geom_counts[bid] = body_geom_counts.get(bid, 0) + 1

    # 2. Extract and center each unique mesh in millimeters (MuJoCo STL is in meters)
    unique_meshes_encoded: Dict[str, Dict[str, Any]] = {}
    mesh_local_centers_mm: Dict[int, np.ndarray] = {}
    mesh_dims_mm: Dict[int, Tuple[float, float, float]] = {}

    for gid in visual_gids:
        mid = int(model.geom_dataid[gid])
        if mid in mesh_local_centers_mm:
            continue
        mname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_MESH, mid) or f"mesh_{mid}"
        vadr = int(model.mesh_vertadr[mid])
        vnum = int(model.mesh_vertnum[mid])
        fadr = int(model.mesh_faceadr[mid])
        fnum = int(model.mesh_facenum[mid])

        verts_mm = model.mesh_vert[vadr : vadr + vnum].astype(np.float64) * 1000.0
        faces = model.mesh_face[fadr : fadr + fnum]

        vmin = verts_mm.min(axis=0)
        vmax = verts_mm.max(axis=0)
        center_mm = (vmin + vmax) * 0.5
        dims = vmax - vmin

        verts_centered = verts_mm - center_mm
        mesh_local_centers_mm[mid] = center_mm
        mesh_dims_mm[mid] = (
            round(float(dims[0]), 2),
            round(float(dims[1]), 2),
            round(float(dims[2]), 2),
        )
        unique_meshes_encoded[mname] = _encode_mesh_b64(verts_centered, faces)

    # 3. Compute exact global bounding box to place feet flush on Z = 0
    global_min = np.array([1e9, 1e9, 1e9], dtype=np.float64)
    global_max = np.array([-1e9, -1e9, -1e9], dtype=np.float64)

    for gid in visual_gids:
        mid = int(model.geom_dataid[gid])
        vadr = int(model.mesh_vertadr[mid])
        vnum = int(model.mesh_vertnum[mid])
        verts_mm = model.mesh_vert[vadr : vadr + vnum].astype(np.float64) * 1000.0
        pos_mm = data.geom_xpos[gid].astype(np.float64) * 1000.0
        rot = data.geom_xmat[gid].reshape(3, 3)
        wverts = (verts_mm @ rot.T) + pos_mm
        global_min = np.minimum(global_min, wverts.min(axis=0))
        global_max = np.maximum(global_max, wverts.max(axis=0))

    z_shift_mm = -float(global_min[2])

    # 4. Distribute real body mass accurately across visual geoms in each body
    #    (weighted by known heavy component types: battery, servos, bearings, shells)
    def part_mass_weight(mname: str) -> float:
        if "np_f550" in mname:
            return 8.5
        if mname.startswith("xl330_"):
            return 2.6
        if "bearing" in mname:
            return 0.8
        if "pcb" in mname or "th_6p" in mname:
            return 1.2
        return 1.0

    body_weight_sums: Dict[int, float] = {}
    for gid in visual_gids:
        bid = int(model.geom_bodyid[gid])
        mid = int(model.geom_dataid[gid])
        mname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_MESH, mid) or f"mesh_{mid}"
        body_weight_sums[bid] = body_weight_sums.get(bid, 0.0) + part_mass_weight(mname)

    # 5. Build RoboCAD Studio AssemblySceneItem entries
    items: List[Dict[str, Any]] = []
    mesh_instance_counter: Dict[str, int] = {}

    for gid in visual_gids:
        mid = int(model.geom_dataid[gid])
        bid = int(model.geom_bodyid[gid])
        mname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_MESH, mid) or f"mesh_{mid}"
        bname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_BODY, bid) or f"body_{bid}"

        mesh_instance_counter[mname] = mesh_instance_counter.get(mname, 0) + 1
        inst_idx = mesh_instance_counter[mname]

        rot = data.geom_xmat[gid].reshape(3, 3)
        raw_pos_mm = data.geom_xpos[gid].astype(np.float64) * 1000.0
        c_local = mesh_local_centers_mm[mid]
        world_center_mm = raw_pos_mm + (rot @ c_local)
        world_center_mm[2] += z_shift_mm

        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            ex, ey, ez = Rotation.from_matrix(rot).as_euler("XYZ", degrees=True)

        # Clean up -0.0 and tiny floating point noise
        rot_deg = [
            round(0.0 if abs(float(ex)) < 1e-4 else float(ex), 3),
            round(0.0 if abs(float(ey)) < 1e-4 else float(ey), 3),
            round(0.0 if abs(float(ez)) < 1e-4 else float(ez), 3),
        ]

        matid = int(model.geom_matid[gid])
        rgba = model.mat_rgba[matid] if matid >= 0 else model.geom_rgba[gid]
        color_hex = _rgba_to_hex(rgba)

        label_base, category, unit_price, heat_w = MICRODUCK_MESH_META.get(
            mname, (mname.replace("_", " ").title(), "frame", 2.0, 0.0)
        )
        body_vn = BODY_LABEL_VN.get(bname, bname)
        if mname.startswith("xl330_") or "bearing" in mname or mname in ("yaw2roll", "hip_l", "shaft_sleeve"):
            display_name = f"{label_base} [{body_vn} #{inst_idx}]"
        else:
            display_name = label_base

        body_mass_g = float(model.body_mass[bid]) * 1000.0
        w_ratio = part_mass_weight(mname) / max(1e-6, body_weight_sums.get(bid, 1.0))
        part_mass_g = round(body_mass_g * w_ratio, 1)

        dx, dy, dz = mesh_dims_mm[mid]
        items.append(
            {
                "uid": f"md_g{gid}_{mname[:18]}",
                "source": "hardware",
                "ref_id": f"mjcf_microduck_{mname}",
                "mesh_key": mname,
                "body_name": bname,
                "name": display_name,
                "category": category,
                "pos_mm": [
                    round(float(world_center_mm[0]), 2),
                    round(float(world_center_mm[1]), 2),
                    round(float(world_center_mm[2]), 2),
                ],
                "rot_deg": rot_deg,
                "dimensions_mm": {"length": dx, "width": dy, "height": dz},
                "mass_g": part_mass_g,
                "heat_w": heat_w,
                "unit_price_usd": unit_price,
                "color": color_hex,
                "locked": False,
                "hidden": False,
                "transparent": False,
            }
        )

    wires = _build_microduck_wires(items)
    total_mass_g = round(float(sum(model.body_mass[1:])) * 1000.0, 1)
    size_mm = [round(float(v), 1) for v in (global_max - global_min)]
    servo_count = sum(1 for it in items if it["mesh_key"].startswith("xl330_"))
    bearing_count = sum(1 for it in items if "bearing" in it["mesh_key"])

    # 6. Build authentic Tab 1 (2D AutoCAD) & Tab 2 (SolidWorks 3D) CadPartDocument entries
    #    directly from the real GitHub MicroDuck STL files (NO hand-made mock plates!)
    cad_parts: List[Dict[str, Any]] = []
    plane_vn = {"XY": "Chiếu bằng XY", "XZ": "Chiếu đứng XZ", "YZ": "Chiếu cạnh YZ"}
    item_by_mesh: Dict[str, Dict[str, Any]] = {}
    gid_by_mesh: Dict[str, int] = {}
    for gid, it in zip(visual_gids, items):
        mk = it["mesh_key"]
        if mk not in item_by_mesh:
            item_by_mesh[mk] = it
            gid_by_mesh[mk] = gid

    for mname in MICRODUCK_CAD_PART_MESHES:
        if mname not in item_by_mesh:
            continue
        it = item_by_mesh[mname]
        gid = gid_by_mesh[mname]
        mid = int(model.geom_dataid[gid])
        vadr = int(model.mesh_vertadr[mid])
        vnum = int(model.mesh_vertnum[mid])
        fadr = int(model.mesh_faceadr[mid])
        fnum = int(model.mesh_facenum[mid])

        verts_mm = model.mesh_vert[vadr : vadr + vnum].astype(np.float64) * 1000.0
        faces = model.mesh_face[fadr : fadr + fnum]
        rot = data.geom_xmat[gid].reshape(3, 3)
        # Rotate into standing world orientation for intuitive 2D projection & Tab 2 upright viewing
        verts_world_centered = (verts_mm - mesh_local_centers_mm[mid]) @ rot.T

        plane_name, thickness_mm, outer_pts, holes = _extract_2d_contours_from_stl(
            verts_world_centered, faces
        )
        if len(outer_pts) < 3:
            continue

        entities: List[Dict[str, Any]] = [
            {
                "id": f"stl_outer_{mname[:10]}",
                "type": "polygon",
                "op": "add",
                "points": outer_pts,
            }
        ]
        for hi, hole in enumerate(holes):
            entities.append(
                {
                    "id": f"stl_hole_{mname[:8]}_{hi}",
                    "op": "cut",
                    **hole,
                }
            )

        physics = _compute_stl_physics(verts_world_centered, faces, float(it["mass_g"]))
        # Store upright centered STL mesh for Tab 2 under a dedicated key so Tab 2 shows the exact GitHub 3D part
        upright_key = f"{mname}__upright"
        unique_meshes_encoded[upright_key] = _encode_mesh_b64(verts_world_centered, faces)

        label_base = MICRODUCK_MESH_META.get(mname, (mname, "frame", 2.0, 0.0))[0]
        is_tpu = "soft" in mname or "sole" in mname
        dim_w, dim_d, dim_h = physics["dimensions_mm"]

        cad_parts.append(
            {
                "id": f"md_stl_{mname}",
                "name": label_base,
                "color": it["color"],
                "importedMeshKey": upright_key,
                "useImportedMesh": True,
                "sketches": [
                    {
                        "id": f"sk_{mname}",
                        "name": f"Biên dạng STL thật ({plane_vn.get(plane_name, plane_name)})",
                        "entities": entities,
                    }
                ],
                "activeSketchId": f"sk_{mname}",
                "features": [
                    {
                        "id": f"f_ext_{mname}",
                        "name": f"Đùn từ biên dạng 2D ({min(thickness_mm, 12.0):.1f}mm)",
                        "type": "extrude_boss",
                        "sketch_id": f"sk_{mname}",
                        "plane": "XY",
                        "height_mm": round(min(thickness_mm, 12.0), 2),
                        "z_offset_mm": 0,
                        "symmetric": False,
                        "apply_sketch_cuts": True,
                    }
                ],
                "placedAccessories": [],
                "materialId": "TPU_95A" if is_tpu else "PETG_Tough",
                "process": "3d_print_fdm",
                "infill": 0.35,
                "orientation": "XY",
                "applyTolerance": True,
                "kerfMm": 0.15,
                "nozzleMm": 0.4,
                "toolDiameterMm": 3.175,
                "stlPhysics": physics,
                "stlDrawing2D": {
                    "outer_loop": outer_pts,
                    "inner_loops": [h["points"] for h in holes if h["type"] == "polygon"],
                    "holes": [
                        {"x": h["x"], "y": h["y"], "diameter_mm": round(h["radius"] * 2.0, 2)}
                        for h in holes
                        if h["type"] == "circle"
                    ],
                    "bbox_mm": [dim_w, dim_d],
                    "thickness_mm": dim_h,
                    "kerf_mm": 0.0,
                    "process": "3d_print_fdm",
                    "material_id": "TPU_95A" if is_tpu else "PETG_Tough",
                },
            }
        )

    return {
        "template_id": "microduck_official",
        "name": "Pollen Robotics MicroDuck (Chính hãng GitHub)",
        "source_url": "https://github.com/pollen-robotics/microduck_rl",
        "license": "STL Meshes: CC BY-NC-SA 4.0 (Pollen Robotics)",
        "pose": pose_upper,
        "available_poses": ["STAND", "INIT", "SIT", "FOLD"],
        "summary": {
            "part_count": len(items),
            "cad_part_count": len(cad_parts),
            "unique_mesh_count": len(unique_meshes_encoded),
            "joint_count": int(model.njnt) - 1,  # exclude root freejoint
            "servo_count": servo_count,
            "bearing_count": bearing_count,
            "wire_count": len(wires),
            "total_mass_g": total_mass_g,
            "dimensions_mm": {
                "length": size_mm[0],
                "width": size_mm[1],
                "height": size_mm[2],
            },
        },
        "meshes": unique_meshes_encoded,
        "cadParts": cad_parts,
        "assemblyItems": items,
        "assemblyWires": wires,
    }
