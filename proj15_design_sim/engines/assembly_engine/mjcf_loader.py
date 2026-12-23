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
import io
import json
import math
import os
import re
import shutil
import struct
import warnings
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Tuple

import mujoco
import numpy as np
from scipy.ndimage import binary_closing, binary_fill_holes, minimum_filter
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


def _slice_stl_plane_segments(
    verts_mm: np.ndarray,
    faces: np.ndarray,
    slice_axis: int,
    ax_u: int,
    ax_v: int,
    plane_val: float = 0.0,
    max_segments: int = 900,
) -> List[List[float]]:
    """
    Exact vectorized triangle-plane intersection cross-section.
    Returns 2D line segments [[u1, v1, u2, v2], ...] on plane coords[slice_axis] == plane_val.
    """
    s = verts_mm[:, slice_axis] - plane_val
    # Avoid exact zero degeneracy by tiny deterministic nudge
    s = np.where(np.abs(s) < 1e-6, 1e-6, s)

    s0 = s[faces[:, 0]]
    s1 = s[faces[:, 1]]
    s2 = s[faces[:, 2]]

    above = (s0 > 0).astype(np.int8) + (s1 > 0).astype(np.int8) + (s2 > 0).astype(np.int8)
    cross_idx = np.where((above == 1) | (above == 2))[0]
    if cross_idx.size == 0:
        return []

    cf = faces[cross_idx]
    p0 = verts_mm[cf[:, 0]]
    p1 = verts_mm[cf[:, 1]]
    p2 = verts_mm[cf[:, 2]]
    d0 = s[cf[:, 0]]
    d1 = s[cf[:, 1]]
    d2 = s[cf[:, 2]]

    # Collect the 2 edge crossings per intersecting triangle
    e01 = (d0 * d1) < 0.0
    e12 = (d1 * d2) < 0.0
    e20 = (d2 * d0) < 0.0

    n = cf.shape[0]
    pts_a = np.zeros((n, 2), dtype=np.float64)
    pts_b = np.zeros((n, 2), dtype=np.float64)
    has_a = np.zeros(n, dtype=bool)
    has_b = np.zeros(n, dtype=bool)

    def _interp(pa: np.ndarray, pb: np.ndarray, da: np.ndarray, db: np.ndarray, mask: np.ndarray) -> None:
        if not np.any(mask):
            return
        t = da[mask] / (da[mask] - db[mask])
        u_hit = pa[mask, ax_u] + t * (pb[mask, ax_u] - pa[mask, ax_u])
        v_hit = pa[mask, ax_v] + t * (pb[mask, ax_v] - pa[mask, ax_v])
        first = mask & (~has_a)
        second = mask & has_a & (~has_b)
        if np.any(first):
            idx_m = first[mask]
            pts_a[first, 0] = u_hit[idx_m]
            pts_a[first, 1] = v_hit[idx_m]
            has_a[first] = True
        if np.any(second):
            idx_m = second[mask]
            pts_b[second, 0] = u_hit[idx_m]
            pts_b[second, 1] = v_hit[idx_m]
            has_b[second] = True

    _interp(p0, p1, d0, d1, e01)
    _interp(p1, p2, d1, d2, e12)
    _interp(p2, p0, d2, d0, e20)

    valid = has_a & has_b
    if not np.any(valid):
        return []

    a_ok = pts_a[valid]
    b_ok = pts_b[valid]
    seg_len = np.hypot(b_ok[:, 0] - a_ok[:, 0], b_ok[:, 1] - a_ok[:, 1])
    keep = seg_len > 0.15
    a_ok = a_ok[keep]
    b_ok = b_ok[keep]

    if a_ok.shape[0] > max_segments:
        step = max(1, int(math.ceil(a_ok.shape[0] / max_segments)))
        a_ok = a_ok[::step]
        b_ok = b_ok[::step]

    return [
        [round(float(a_ok[i, 0]), 2), round(float(a_ok[i, 1]), 2), round(float(b_ok[i, 0]), 2), round(float(b_ok[i, 1]), 2)]
        for i in range(a_ok.shape[0])
    ]


def _extract_2d_contour_on_plane(
    verts_mm: np.ndarray,
    faces: np.ndarray,
    ax_u: int,
    ax_v: int,
    ax_h: int,
    grid_n: int = 96,
) -> Tuple[float, List[List[float]], List[Dict[str, Any]]]:
    """
    Project a real 3D STL mesh onto a specified orthographic plane (ax_u, ax_v)
    and extract a clean editable 2D outer polygon plus any inner through-holes.
    """
    vmin = verts_mm.min(axis=0)
    vmax = verts_mm.max(axis=0)
    spans = vmax - vmin
    thickness_mm = max(2.0, round(float(spans[ax_h]), 2))

    u = verts_mm[:, ax_u] - (vmin[ax_u] + vmax[ax_u]) * 0.5
    v = verts_mm[:, ax_v] - (vmin[ax_v] + vmax[ax_v]) * 0.5
    half_u = max(0.5, float(spans[ax_u]) * 0.5)
    half_v = max(0.5, float(spans[ax_v]) * 0.5)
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
        (0.25, 0.75, 0.0),
        (0.75, 0.25, 0.0),
        (0.0, 0.25, 0.75),
        (0.0, 0.75, 0.25),
        (0.25, 0.0, 0.75),
        (0.75, 0.0, 0.25),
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
    big_idx = np.where(np.maximum(np.maximum(e01, e12), e20) > 3.8)[0]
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

    closed = binary_closing(mask.astype(bool), iterations=1)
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
        return thickness_mm, [], []

    outer = max(outer_loops, key=lambda l: abs(_poly_signed_area(l)))
    eps = max(0.5, max(float(spans[ax_u]), float(spans[ax_v])) * 0.011)
    outer_simp = _rdp_simplify_closed(outer, eps=eps)
    if _poly_signed_area(outer_simp) < 0:
        outer_simp = list(reversed(outer_simp))
    outer_pts = [[round(x, 2), round(y, 2)] for x, y in outer_simp]

    hole_mask = filled & (~closed)
    hole_loops = trace_loops(hole_mask)
    holes: List[Dict[str, Any]] = []
    for hl in hole_loops:
        area = abs(_poly_signed_area(hl))
        if area < 2.2:
            continue
        xs = [p[0] for p in hl]
        ys = [p[1] for p in hl]
        cx = (min(xs) + max(xs)) * 0.5
        cy = (min(ys) + max(ys)) * 0.5
        rx = (max(xs) - min(xs)) * 0.5
        ry = (max(ys) - min(ys)) * 0.5
        if min(rx, ry) >= 0.85 and max(rx, ry) / max(0.01, min(rx, ry)) < 1.32:
            holes.append(
                {
                    "type": "circle",
                    "x": round(cx, 2),
                    "y": round(cy, 2),
                    "radius": round((rx + ry) * 0.5, 2),
                }
            )
        elif area >= 7.0:
            hs = _rdp_simplify_closed(hl, eps=0.65)
            if len(hs) >= 4:
                holes.append({"type": "polygon", "points": [[round(x, 2), round(y, 2)] for x, y in hs]})

    return thickness_mm, outer_pts, holes


# In-memory cache of upright centered STL (verts_mm, faces) keyed by (template_id, mesh_key)
# for <15ms live section slicing and multi-view production DXF export.
_UPRIGHT_MESH_CACHE: Dict[Tuple[str, str], Tuple[np.ndarray, np.ndarray]] = {}


def _classify_hole_standard(d_mm: float) -> str:
    """Identify standard mechanical fastener / bearing fit from measured diameter."""
    standards = [
        (2.0, 2.45, "Lỗ vít M2 / M2.2"),
        (2.45, 2.95, "Lỗ vít M2.5 / M2.6"),
        (2.95, 3.6, "Lỗ xuyên M3"),
        (3.8, 4.6, "Lỗ xuyên M4 / Heat-set M3"),
        (4.8, 5.6, "Lỗ trục / M5"),
        (9.4, 10.6, "Lỗ trục Ø10 (F6700)"),
        (14.3, 15.7, "Ổ vòng bi F6700 (Ø15)"),
        (15.7, 16.6, "Lỗ trong bi 22x16x4"),
        (21.2, 22.8, "Ổ vòng bi 6702 (22x16x4)"),
    ]
    for lo, hi, desc in standards:
        if lo <= d_mm <= hi:
            return desc
    return "Lỗ định vị / nhẹ hóa"


def _measure_section_metrics(segments: List[List[float]], offset_mm: float = 0.0) -> Dict[str, Any]:
    """Measure real wall thickness (min & nominal) and cut span directly from STL triangle-plane segments."""
    if len(segments) < 4:
        return {
            "offset_mm": round(float(offset_mm), 2),
            "min_wall_mm": None,
            "nominal_wall_mm": None,
            "cut_span_u": 0.0,
            "cut_span_v": 0.0,
            "segment_count": len(segments),
        }
    arr = np.asarray(segments, dtype=np.float64)
    us = np.concatenate([arr[:, 0], arr[:, 2]])
    vs = np.concatenate([arr[:, 1], arr[:, 3]])
    umin, umax = float(us.min()), float(us.max())
    vmin, vmax = float(vs.min()), float(vs.max())

    gaps: List[float] = []
    span_v = vmax - vmin
    span_u = umax - umin
    if span_v > 1.0:
        for v_scan in np.linspace(vmin + 0.08 * span_v, vmax - 0.08 * span_v, 15):
            y1, y2 = arr[:, 1], arr[:, 3]
            cross = ((y1 <= v_scan) & (y2 > v_scan)) | ((y2 <= v_scan) & (y1 > v_scan))
            if np.count_nonzero(cross) >= 2:
                c = arr[cross]
                t = (v_scan - c[:, 1]) / (c[:, 3] - c[:, 1])
                hits = np.sort(c[:, 0] + t * (c[:, 2] - c[:, 0]))
                for k in range(0, len(hits) - 1, 2):
                    g = float(hits[k + 1] - hits[k])
                    if 0.6 <= g <= 12.0:
                        gaps.append(g)

    if span_u > 1.0:
        for u_scan in np.linspace(umin + 0.08 * span_u, umax - 0.08 * span_u, 15):
            x1, x2 = arr[:, 0], arr[:, 2]
            cross = ((x1 <= u_scan) & (x2 > u_scan)) | ((x2 <= u_scan) & (x1 > u_scan))
            if np.count_nonzero(cross) >= 2:
                c = arr[cross]
                t = (u_scan - c[:, 0]) / (c[:, 2] - c[:, 0])
                hits = np.sort(c[:, 1] + t * (c[:, 3] - c[:, 1]))
                for k in range(0, len(hits) - 1, 2):
                    g = float(hits[k + 1] - hits[k])
                    if 0.6 <= g <= 12.0:
                        gaps.append(g)

    if not gaps:
        return {
            "offset_mm": round(float(offset_mm), 2),
            "min_wall_mm": None,
            "nominal_wall_mm": None,
            "cut_span_u": round(span_u, 2),
            "cut_span_v": round(span_v, 2),
            "segment_count": len(segments),
        }
    g_arr = np.asarray(gaps)
    return {
        "offset_mm": round(float(offset_mm), 2),
        "min_wall_mm": round(float(np.percentile(g_arr, 15)), 2),
        "nominal_wall_mm": round(float(np.median(g_arr)), 2),
        "cut_span_u": round(span_u, 2),
        "cut_span_v": round(span_v, 2),
        "segment_count": len(segments),
    }


def _make_bary_grid(steps: int) -> np.ndarray:
    pts = []
    for i in range(steps + 1):
        for j in range(steps + 1 - i):
            w0 = i / steps
            w1 = j / steps
            w2 = 1.0 - w0 - w1
            pts.append((w0, w1, w2))
    return np.asarray(pts, dtype=np.float32)


_BARY_2 = _make_bary_grid(2)    # 6 samples for <= 2px tris
_BARY_5 = _make_bary_grid(5)    # 21 samples for <= 6px tris
_BARY_10 = _make_bary_grid(10)  # 66 samples for <= 12px tris


def _rasterize_zbuf_exact(
    u_all: np.ndarray,
    v_all: np.ndarray,
    d_all: np.ndarray,
    ff_faces: np.ndarray,
    umin: float,
    span_u: float,
    vmin: float,
    span_v: float,
    G: int = 280,
) -> np.ndarray:
    """
    Zero-leak tiered solid triangle Z-buffer rasterizer in pure NumPy.
    Completely blocks internal & back-side edges behind large flat SolidWorks faces.
    """
    zbuf = np.full((G, G), -1e9, dtype=np.float32)
    if ff_faces.shape[0] == 0:
        return zbuf

    fu = ((u_all[ff_faces] - umin) / span_u * (G - 1)).astype(np.float32)
    fv = ((v_all[ff_faces] - vmin) / span_v * (G - 1)).astype(np.float32)
    fd = d_all[ff_faces].astype(np.float32)

    u0, u1, u2 = fu[:, 0], fu[:, 1], fu[:, 2]
    v0, v1, v2 = fv[:, 0], fv[:, 1], fv[:, 2]
    d0, d1, d2 = fd[:, 0], fd[:, 1], fd[:, 2]

    iu_min = np.clip(np.floor(np.minimum(np.minimum(u0, u1), u2)).astype(np.int32), 0, G - 1)
    iu_max = np.clip(np.ceil(np.maximum(np.maximum(u0, u1), u2)).astype(np.int32), 0, G - 1)
    iv_min = np.clip(np.floor(np.minimum(np.minimum(v0, v1), v2)).astype(np.int32), 0, G - 1)
    iv_max = np.clip(np.ceil(np.maximum(np.maximum(v0, v1), v2)).astype(np.int32), 0, G - 1)

    bmax = np.maximum(iu_max - iu_min, iv_max - iv_min)

    def _stamp(mask: np.ndarray, bary: np.ndarray) -> None:
        if not np.any(mask):
            return
        su = fu[mask] @ bary.T
        sv = fv[mask] @ bary.T
        sd = fd[mask] @ bary.T
        iu = np.clip(np.rint(su).astype(np.int32), 0, G - 1).ravel()
        iv = np.clip(np.rint(sv).astype(np.int32), 0, G - 1).ravel()
        np.maximum.at(zbuf, (iv, iu), sd.ravel())

    _stamp(bmax <= 2, _BARY_2)
    _stamp((bmax > 2) & (bmax <= 6), _BARY_5)
    _stamp((bmax > 6) & (bmax <= 12), _BARY_10)

    big_idx = np.where(bmax > 12)[0]
    if big_idx.size > 0:
        area2 = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)
        for ti in big_idx:
            a2 = float(area2[ti])
            if abs(a2) < 1e-6:
                continue
            inv_a2 = 1.0 / a2
            x0, x1 = int(iu_min[ti]), int(iu_max[ti])
            y0, y1 = int(iv_min[ti]), int(iv_max[ti])
            xs = np.arange(x0, x1 + 1, dtype=np.float32)
            ys = np.arange(y0, y1 + 1, dtype=np.float32)
            gx, gy = np.meshgrid(xs, ys)
            ax, ay = float(u0[ti]), float(v0[ti])
            bx, by = float(u1[ti]), float(v1[ti])
            cx, cy = float(u2[ti]), float(v2[ti])
            w0 = ((bx - gx) * (cy - gy) - (cx - gx) * (by - gy)) * inv_a2
            w1 = ((cx - gx) * (ay - gy) - (ax - gx) * (cy - gy)) * inv_a2
            w2 = 1.0 - w0 - w1
            inside = (w0 >= -0.015) & (w1 >= -0.015) & (w2 >= -0.015)
            if not np.any(inside):
                continue
            z_tri = w0 * d0[ti] + w1 * d1[ti] + w2 * d2[ti]
            sub = zbuf[y0 : y1 + 1, x0 : x1 + 1]
            sub[inside] = np.maximum(sub[inside], z_tri[inside])
    return zbuf


def _merge_collinear_segments(
    segs: List[List[float]],
    gap_tol: float = 0.35,
    angle_bin_deg: float = 2.0,
    offset_bin_mm: float = 0.25,
    min_keep_len: float = 0.45,
) -> List[List[float]]:
    """
    Merge fragmented collinear & duplicate 2D CAD segments into clean continuous vector lines.
    Dramatically reduces STL tessellation noise and produces native SolidWorks HLR quality.
    """
    if len(segs) <= 1:
        return segs

    buckets: Dict[Tuple[int, int], List[Tuple[float, float, float, float, float, float]]] = defaultdict(list)
    for x0, y0, x1, y1 in segs:
        dx = x1 - x0
        dy = y1 - y0
        L = math.hypot(dx, dy)
        if L < 1e-4:
            continue
        ang = math.degrees(math.atan2(dy, dx)) % 180.0
        ab = int(round(ang / angle_bin_deg)) % int(round(180.0 / angle_bin_deg))
        rad = math.radians(ab * angle_bin_deg)
        tx, ty = math.cos(rad), math.sin(rad)
        nx, ny = -ty, tx
        off = 0.5 * ((x0 + x1) * nx + (y0 + y1) * ny)
        ob = int(round(off / offset_bin_mm))
        t0 = x0 * tx + y0 * ty
        t1 = x1 * tx + y1 * ty
        if t0 > t1:
            t0, t1 = t1, t0
        buckets[(ab, ob)].append((t0, t1, off, tx, ty, nx))

    merged: List[List[float]] = []
    for (ab, _ob), items in buckets.items():
        items.sort(key=lambda it: it[0])
        rad = math.radians(ab * angle_bin_deg)
        tx, ty = math.cos(rad), math.sin(rad)
        nx, ny = -ty, tx
        cur_s, cur_e, cur_off, cur_w = items[0][0], items[0][1], items[0][2], max(0.05, items[0][1] - items[0][0])
        for t0, t1, off, *_ in items[1:]:
            w = max(0.05, t1 - t0)
            if t0 <= cur_e + gap_tol:
                # Weighted average perpendicular offset
                cur_off = (cur_off * cur_w + off * w) / (cur_w + w)
                cur_w += w
                if t1 > cur_e:
                    cur_e = t1
            else:
                if (cur_e - cur_s) >= min_keep_len:
                    merged.append([
                        round(cur_s * tx + cur_off * nx, 2),
                        round(cur_s * ty + cur_off * ny, 2),
                        round(cur_e * tx + cur_off * nx, 2),
                        round(cur_e * ty + cur_off * ny, 2),
                    ])
                cur_s, cur_e, cur_off, cur_w = t0, t1, off, w
        if (cur_e - cur_s) >= min_keep_len:
            merged.append([
                round(cur_s * tx + cur_off * nx, 2),
                round(cur_s * ty + cur_off * ny, 2),
                round(cur_e * tx + cur_off * nx, 2),
                round(cur_e * ty + cur_off * ny, 2),
            ])
    return merged


def _extract_feature_and_silhouette_edges(
    verts_mm: np.ndarray,
    faces: np.ndarray,
    view_dir: np.ndarray,
    u_axis: np.ndarray,
    v_axis: np.ndarray,
    sharp_deg: float = 38.0,
    max_visible: int = 1200,
    max_hidden: int = 260,
    strict_hlr: bool = False,
) -> Tuple[List[List[float]], List[List[float]], List[float]]:
    """
    SolidWorks/AutoCAD-grade Hidden-Line-Removal (HLR) engineering projection:
    - Extracts crisp mechanical sharp edges (dihedral > sharp_deg) & exact silhouette edges.
    - Builds a zero-leak 280x280 exact triangle Z-buffer so back-wall / interior edges NEVER bleed through flat plates.
    - Subdivides long edges for accurate partial occlusion clipping against foreground ribs/walls.
    - Merges fragmented collinear STL edges into clean continuous CAD lines.
    """
    vdir = view_dir / max(1e-12, float(np.linalg.norm(view_dir)))
    ua = u_axis / max(1e-12, float(np.linalg.norm(u_axis)))
    va = v_axis / max(1e-12, float(np.linalg.norm(v_axis)))

    p0 = verts_mm[faces[:, 0]]
    p1 = verts_mm[faces[:, 1]]
    p2 = verts_mm[faces[:, 2]]
    fn = np.cross(p1 - p0, p2 - p0)
    fl = np.linalg.norm(fn, axis=1, keepdims=True)
    fn = fn / np.maximum(fl, 1e-12)
    front_facing = (fn @ vdir) > 1e-5

    nf = faces.shape[0]
    all_edges = np.sort(
        np.vstack(
            [
                np.stack([faces[:, 0], faces[:, 1]], axis=1),
                np.stack([faces[:, 1], faces[:, 2]], axis=1),
                np.stack([faces[:, 2], faces[:, 0]], axis=1),
            ]
        ),
        axis=1,
    )
    edge_face = np.tile(np.arange(nf, dtype=np.int32), 3)
    keys = all_edges[:, 0].astype(np.int64) * 1_000_000 + all_edges[:, 1].astype(np.int64)
    order = np.argsort(keys)
    keys_s = keys[order]
    edges_s = all_edges[order]
    faces_s = edge_face[order]

    same = keys_s[:-1] == keys_s[1:]
    pair_idx = np.where(same)[0]
    fA = faces_s[pair_idx]
    fB = faces_s[pair_idx + 1]

    cos_thresh = math.cos(math.radians(sharp_deg))
    dots = np.einsum("ij,ij->i", fn[fA], fn[fB])
    is_sharp = dots < cos_thresh
    is_sil = front_facing[fA] != front_facing[fB]
    keep = is_sharp | is_sil

    sel_edges = edges_s[pair_idx[keep]]
    sel_fA = fA[keep]
    sel_fB = fB[keep]
    sel_is_sil = is_sil[keep]

    u_all = verts_mm @ ua
    v_all = verts_mm @ va
    d_all = verts_mm @ vdir

    umin, umax = float(u_all.min()), float(u_all.max())
    vmin, vmax = float(v_all.min()), float(v_all.max())
    span_u = max(1e-3, umax - umin)
    span_v = max(1e-3, vmax - vmin)
    span_max = max(span_u, span_v)
    uc, vc = 0.5 * (umin + umax), 0.5 * (vmin + vmax)

    if sel_edges.shape[0] == 0:
        return [], [], [round(span_u, 2), round(span_v, 2)]

    # Exact zero-leak 280x280 solid triangle Z-buffer
    G = 280
    zbuf = _rasterize_zbuf_exact(u_all, v_all, d_all, faces[front_facing], umin, span_u, vmin, span_v, G=G)
    # 3x3 minimum neighborhood Z-buffer ONLY for outer silhouette edges on steep curved domes
    zbuf_sil = minimum_filter(zbuf, size=3)

    eu0, ev0, ed0 = u_all[sel_edges[:, 0]], v_all[sel_edges[:, 0]], d_all[sel_edges[:, 0]]
    eu1, ev1, ed1 = u_all[sel_edges[:, 1]], v_all[sel_edges[:, 1]], d_all[sel_edges[:, 1]]
    seg_len_2d = np.hypot(eu1 - eu0, ev1 - ev0)
    min_seg_mm = max(0.22, span_max * 0.0024)
    # Keep shorter curved silhouette arcs while pruning interior tessellation micro-slivers
    non_degen = np.where(sel_is_sil, seg_len_2d > max(0.14, span_max * 0.0014), seg_len_2d > min_seg_mm)

    eu0, ev0, ed0 = eu0[non_degen], ev0[non_degen], ed0[non_degen]
    eu1, ev1, ed1 = eu1[non_degen], ev1[non_degen], ed1[non_degen]
    sfA, sfB = sel_fA[non_degen], sel_fB[non_degen]
    s_sil = sel_is_sil[non_degen]
    seg_len_2d = seg_len_2d[non_degen]

    if eu0.size == 0:
        return [], [], [round(span_u, 2), round(span_v, 2)]

    depth_span = max(1.0, float(d_all.max() - d_all.min()))
    depth_tol = max(0.9, depth_span * (0.015 if strict_hlr else 0.02))
    front_adj = front_facing[sfA] | front_facing[sfB]

    # Subdivide long edges (> 7px) so partial occlusion clips cleanly right at foreground boundaries
    px_len = seg_len_2d / span_max * (G - 1)
    n_sub = np.clip(np.ceil(px_len / 7.0).astype(np.int32), 1, 10)
    total_sub = int(n_sub.sum())

    if total_sub == eu0.size:
        su0, sv0, sd0, su1, sv1, sd1 = eu0, ev0, ed0, eu1, ev1, ed1
        s_front = front_adj
        s_is_sil_sub = s_sil
    else:
        edge_rep = np.repeat(np.arange(eu0.size, dtype=np.int32), n_sub)
        starts = np.cumsum(n_sub) - n_sub
        local_k = np.arange(total_sub, dtype=np.int32) - np.repeat(starts, n_sub)
        denom = np.repeat(n_sub, n_sub).astype(np.float64)
        t_a = local_k / denom
        t_b = (local_k + 1.0) / denom
        su0 = eu0[edge_rep] + (eu1[edge_rep] - eu0[edge_rep]) * t_a
        sv0 = ev0[edge_rep] + (ev1[edge_rep] - ev0[edge_rep]) * t_a
        sd0 = ed0[edge_rep] + (ed1[edge_rep] - ed0[edge_rep]) * t_a
        su1 = eu0[edge_rep] + (eu1[edge_rep] - eu0[edge_rep]) * t_b
        sv1 = ev0[edge_rep] + (ev1[edge_rep] - ev0[edge_rep]) * t_b
        sd1 = ed0[edge_rep] + (ed1[edge_rep] - ed0[edge_rep]) * t_b
        s_front = front_adj[edge_rep]
        s_is_sil_sub = s_sil[edge_rep]

    # Multi-point visibility check at t = 0.25, 0.50, 0.75 along every sub-segment
    vis_votes = np.zeros(su0.size, dtype=np.int8)
    for t_s in (0.25, 0.50, 0.75):
        pu = su0 + (su1 - su0) * t_s
        pv = sv0 + (sv1 - sv0) * t_s
        pd = sd0 + (sd1 - sd0) * t_s
        iu = np.clip(np.rint((pu - umin) / span_u * (G - 1)).astype(np.int32), 0, G - 1)
        iv = np.clip(np.rint((pv - vmin) / span_v * (G - 1)).astype(np.int32), 0, G - 1)
        zb_val = np.where(s_is_sil_sub, zbuf_sil[iv, iu], zbuf[iv, iu])
        vis_votes += (pd >= (zb_val - depth_tol)).astype(np.int8)

    # Strict HLR (3D Isometric): outer silhouettes stay 100% continuous (>=2), interior edges require 3/3!
    if strict_hlr:
        is_vis = s_front & np.where(s_is_sil_sub, vis_votes >= 2, vis_votes >= 3)
    else:
        is_vis = s_front & (vis_votes >= 2)

    vis_idx = np.where(is_vis)[0]
    hid_idx = np.where(~is_vis)[0]

    raw_vis_sil: List[List[float]] = []
    raw_vis_feat: List[List[float]] = []
    for i in vis_idx:
        seg = [float(su0[i] - uc), float(sv0[i] - vc), float(su1[i] - uc), float(sv1[i] - vc)]
        if s_is_sil_sub[i]:
            raw_vis_sil.append(seg)
        else:
            raw_vis_feat.append(seg)

    min_keep = max(0.42, span_max * 0.0038)
    # Preserve curved silhouette arcs down to 0.2mm while merging straight collinear pieces
    merged_sil = _merge_collinear_segments(
        raw_vis_sil,
        gap_tol=max(0.28, span_max * 0.003),
        angle_bin_deg=2.0,
        offset_bin_mm=0.22,
        min_keep_len=max(0.18, span_max * 0.0016),
    )
    merged_feat = _merge_collinear_segments(
        raw_vis_feat,
        gap_tol=max(0.35, span_max * 0.004),
        angle_bin_deg=2.0,
        offset_bin_mm=0.25,
        min_keep_len=min_keep,
    )

    # Keep ALL silhouette edges first, then longest sharp mechanical feature edges
    merged_feat.sort(key=lambda s: math.hypot(s[2] - s[0], s[3] - s[1]), reverse=True)
    budget_feat = max(0, max_visible - len(merged_sil))
    vis_segs = merged_sil + merged_feat[:budget_feat]

    if max_hidden <= 0 or hid_idx.size == 0:
        hid_segs: List[List[float]] = []
    else:
        # Only keep significant hidden structural edges (not back-side tiny tessellation clutter)
        raw_hid = [
            [float(su0[i] - uc), float(sv0[i] - vc), float(su1[i] - uc), float(sv1[i] - vc)]
            for i in hid_idx
        ]
        hid_merged = _merge_collinear_segments(raw_hid, gap_tol=max(0.45, span_max * 0.005), min_keep_len=max(1.2, span_max * 0.012))
        hid_merged.sort(key=lambda s: math.hypot(s[2] - s[0], s[3] - s[1]), reverse=True)
        hid_segs = hid_merged[:max_hidden]

    return vis_segs, hid_segs, [round(span_u, 2), round(span_v, 2)]


def _detect_3d_circular_features(
    verts_mm: np.ndarray, faces: np.ndarray, sharp_deg: float = 36.0
) -> Dict[str, List[Dict[str, Any]]]:
    """
    Detect REAL 3D cylindrical holes, screw bosses, counterbores, and bearing seats
    directly from coplanar sharp edge loops in the STL mesh (including blind holes!).
    Grouped by orthographic view ('top_xy', 'front_xz', 'side_yz').
    """
    p0 = verts_mm[faces[:, 0]]
    p1 = verts_mm[faces[:, 1]]
    p2 = verts_mm[faces[:, 2]]
    fn = np.cross(p1 - p0, p2 - p0)
    fn = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)

    nf = faces.shape[0]
    all_edges = np.sort(
        np.vstack(
            [
                np.stack([faces[:, 0], faces[:, 1]], axis=1),
                np.stack([faces[:, 1], faces[:, 2]], axis=1),
                np.stack([faces[:, 2], faces[:, 0]], axis=1),
            ]
        ),
        axis=1,
    )
    edge_face = np.tile(np.arange(nf, dtype=np.int32), 3)
    keys = all_edges[:, 0].astype(np.int64) * 1_000_000 + all_edges[:, 1].astype(np.int64)
    order = np.argsort(keys)
    keys_s, edges_s, faces_s = keys[order], all_edges[order], edge_face[order]
    pair_idx = np.where(keys_s[:-1] == keys_s[1:])[0]
    fA, fB = faces_s[pair_idx], faces_s[pair_idx + 1]
    dots = np.einsum("ij,ij->i", fn[fA], fn[fB])
    sharp_edges = edges_s[pair_idx[dots < math.cos(math.radians(sharp_deg))]]

    adj: Dict[int, List[int]] = defaultdict(list)
    for a, b in sharp_edges.tolist():
        adj[a].append(b)
        adj[b].append(a)

    visited_edges = set()
    raw_circles: List[Tuple[int, float, List[float]]] = []
    for start_v, nbrs in adj.items():
        if len(nbrs) != 2:
            continue
        for nxt in nbrs:
            ek = (min(start_v, nxt), max(start_v, nxt))
            if ek in visited_edges:
                continue
            loop = [start_v]
            prev, cur = start_v, nxt
            visited_edges.add(ek)
            closed = False
            while len(loop) < 220:
                loop.append(cur)
                cnbrs = adj[cur]
                if len(cnbrs) != 2:
                    break
                n2 = cnbrs[0] if cnbrs[1] == prev else cnbrs[1]
                ek2 = (min(cur, n2), max(cur, n2))
                if n2 == start_v:
                    visited_edges.add(ek2)
                    closed = True
                    break
                if ek2 in visited_edges:
                    break
                visited_edges.add(ek2)
                prev, cur = cur, n2
            if not closed or len(loop) < 8:
                continue
            pts = verts_mm[loop]
            center = pts.mean(axis=0)
            rel = pts - center
            _, svals, vh = np.linalg.svd(rel, full_matrices=False)
            if svals[0] < 0.7:
                continue
            if (svals[2] / max(svals[0], 1e-6)) > 0.045:
                continue
            normal = vh[2]
            radii = np.linalg.norm(rel, axis=1)
            rmean = float(radii.mean())
            rstd = float(radii.std())
            if 0.75 <= rmean <= 24.0 and (rstd / rmean) < 0.045:
                ax_idx = int(np.argmax(np.abs(normal)))
                if abs(normal[ax_idx]) > 0.92:
                    raw_circles.append((ax_idx, round(rmean * 2.0, 2), [round(float(x), 2) for x in center]))

    # Center coordinates relative to bbox center so they match projected view coordinates
    vmin = verts_mm.min(axis=0)
    vmax = verts_mm.max(axis=0)
    c0 = 0.5 * (vmin + vmax)

    axis_to_view = {2: ("top_xy", 0, 1), 1: ("front_xz", 0, 2), 0: ("side_yz", 1, 2)}
    by_view: Dict[str, List[Dict[str, Any]]] = {"top_xy": [], "front_xz": [], "side_yz": []}

    # Deduplicate same-axis concentric rings & opposite ends of through-holes
    # Keep inner bore if two concentric circles are within 1.4mm (chamfer rim) or keep distinct counterbore/bearing seat
    for ax, d_mm, ctr in sorted(raw_circles, key=lambda x: (-x[1], x[0])):
        vkey, ui, vi = axis_to_view[ax]
        u = round(float(ctr[ui] - c0[ui]), 2)
        v = round(float(ctr[vi] - c0[vi]), 2)
        existing = by_view[vkey]
        dup = False
        for ex in existing:
            if math.hypot(u - ex["x"], v - ex["y"]) < 1.1:
                if abs(d_mm - ex["radius"] * 2.0) < 1.35:
                    # Prefer smaller inner bore diameter over outer chamfer rim
                    if d_mm < ex["radius"] * 2.0:
                        ex["radius"] = round(d_mm * 0.5, 2)
                    dup = True
                    break
        if not dup:
            existing.append({"type": "circle", "x": u, "y": v, "radius": round(d_mm * 0.5, 2)})

    return by_view


def _extract_key_step_dims(
    vis_segs: List[List[float]], span_u: float, span_v: float
) -> Dict[str, List[float]]:
    """
    Find major horizontal & vertical planar step coordinates (flanges, shoulders, ribs)
    directly from long axis-aligned visible feature edges for ISO baseline step dimensioning.
    """
    if not vis_segs:
        return {"u_steps": [], "v_steps": []}
    arr = np.asarray(vis_segs, dtype=np.float64)
    dx = np.abs(arr[:, 2] - arr[:, 0])
    dy = np.abs(arr[:, 3] - arr[:, 1])

    # Vertical edges -> notable U coordinates
    vert_mask = (dx < 0.25) & (dy > max(2.8, span_v * 0.14))
    horiz_mask = (dy < 0.25) & (dx > max(2.8, span_u * 0.14))

    def cluster_coords(vals: np.ndarray, weights: np.ndarray, half_span: float) -> List[float]:
        if vals.size == 0:
            return []
        # Cluster values within 0.6mm and weight by total edge length
        order = np.argsort(vals)
        v_s = vals[order]
        w_s = weights[order]
        clusters: List[Tuple[float, float]] = []
        cur_v, cur_w = float(v_s[0]), float(w_s[0])
        for vv, ww in zip(v_s[1:], w_s[1:]):
            if abs(float(vv) - cur_v) < 0.65:
                cur_v = (cur_v * cur_w + float(vv) * float(ww)) / (cur_w + float(ww))
                cur_w += float(ww)
            else:
                clusters.append((cur_v, cur_w))
                cur_v, cur_w = float(vv), float(ww)
        clusters.append((cur_v, cur_w))
        # Keep interior steps (not identical to outer extreme ±half_span)
        interior = [
            (round(c, 2), w)
            for c, w in clusters
            if abs(abs(c) - half_span) > 1.8
        ]
        interior.sort(key=lambda t: -t[1])
        chosen = sorted(c for c, _ in interior[:3])
        return chosen

    u_steps = cluster_coords(0.5 * (arr[vert_mask, 0] + arr[vert_mask, 2]), dy[vert_mask], span_u * 0.5)
    v_steps = cluster_coords(0.5 * (arr[horiz_mask, 1] + arr[horiz_mask, 3]), dx[horiz_mask], span_v * 0.5)
    return {"u_steps": u_steps, "v_steps": v_steps}


def _annotate_view_metrology(
    view_id: str,
    view_label: str,
    holes: List[Dict[str, Any]],
    span_u: float,
    span_v: float,
    start_hole_idx: int,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]], int]:
    """
    Build production hole callouts (ID, Ø, U/V coordinates, edge distances, standard note),
    grouped ISO callouts (e.g. '4x Ø2.43'), and key center-to-center pitch dimensions.
    """
    callouts: List[Dict[str, Any]] = []
    idx = start_hole_idx
    circ_holes = [h for h in holes if h["type"] == "circle"]
    circ_holes.sort(key=lambda h: (-h["radius"], h["x"], h["y"]))

    # Cap per-view callouts to top 14 most significant holes/bores so drawings stay crisp and readable
    for h in circ_holes[:14]:
        d_mm = round(float(h["radius"]) * 2.0, 2)
        u = round(float(h["x"]), 2)
        v = round(float(h["y"]), 2)
        edge_u = round(max(0.0, span_u * 0.5 - abs(u)), 2)
        edge_v = round(max(0.0, span_v * 0.5 - abs(v)), 2)
        callouts.append(
            {
                "id": f"H{idx}",
                "view_id": view_id,
                "view_label": view_label,
                "u_mm": u,
                "v_mm": v,
                "diameter_mm": d_mm,
                "edge_u_mm": edge_u,
                "edge_v_mm": edge_v,
                "note": _classify_hole_standard(d_mm),
            }
        )
        idx += 1

    # Group identical diameters (e.g., 4x Ø2.43 mm, 2x Ø19.03 mm)
    grouped: List[Dict[str, Any]] = []
    for hc in callouts:
        placed = False
        for g in grouped:
            if abs(g["diameter_mm"] - hc["diameter_mm"]) <= 0.25:
                g["count"] += 1
                g["ids"].append(hc["id"])
                placed = True
                break
        if not placed:
            grouped.append(
                {
                    "diameter_mm": hc["diameter_mm"],
                    "count": 1,
                    "ids": [hc["id"]],
                    "note": hc["note"],
                }
            )

    pitches: List[Dict[str, Any]] = []
    if len(callouts) >= 2:
        pairs: List[Tuple[float, Dict[str, Any], Dict[str, Any]]] = []
        for i in range(len(callouts)):
            for j in range(i + 1, len(callouts)):
                a, b = callouts[i], callouts[j]
                dist = math.hypot(b["u_mm"] - a["u_mm"], b["v_mm"] - a["v_mm"])
                if dist >= 4.0:
                    same_d = abs(a["diameter_mm"] - b["diameter_mm"]) < 0.6
                    aligned = abs(b["u_mm"] - a["u_mm"]) < 1.2 or abs(b["v_mm"] - a["v_mm"]) < 1.2
                    priority = (0 if same_d else 100) + (0 if aligned else 35) - a["diameter_mm"] * 1.5 - dist * 0.08
                    pairs.append((priority, a, b))
        pairs.sort(key=lambda t: t[0])
        used_ids = set()
        for _, a, b in pairs:
            if len(pitches) >= 3:
                break
            if a["id"] in used_ids and b["id"] in used_ids:
                continue
            du = round(abs(b["u_mm"] - a["u_mm"]), 2)
            dv = round(abs(b["v_mm"] - a["v_mm"]), 2)
            dist = round(math.hypot(du, dv), 2)
            pitches.append(
                {
                    "from_id": a["id"],
                    "to_id": b["id"],
                    "p1": [a["u_mm"], a["v_mm"]],
                    "p2": [b["u_mm"], b["v_mm"]],
                    "dist_mm": dist,
                    "du_mm": du,
                    "dv_mm": dv,
                }
            )
            used_ids.add(a["id"])
            used_ids.add(b["id"])

    return callouts, pitches, grouped, idx


def _extract_3view_and_sections(verts_mm: np.ndarray, faces: np.ndarray) -> Dict[str, Any]:
    """
    Compute a COMPLETE SolidWorks/AutoCAD 4-quadrant manufacturing drawing package:
    - 3 Orthographic Views (Front XZ, Side YZ, Top XY) with REAL sharp visible edges + dashed hidden lines
    - 1 Isometric 3D Engineering View (4th quadrant) with crisp feature edges + hidden lines
    - 3 Exact mid-plane cross-sections (A-A Z=0, B-B Y=0, C-C X=0) with measured wall thickness
    - 3D circular hole & boss detection (through-holes + blind holes + bearing seats) + pitch & step dimensions
    """
    vmin = verts_mm.min(axis=0)
    vmax = verts_mm.max(axis=0)
    spans = vmax - vmin
    L, W, H = round(float(spans[0]), 2), round(float(spans[1]), 2), round(float(spans[2]), 2)

    # 2D editable outer contours (for Tab 1 SketchCanvas & OpenCascade rebuild)
    t_xy, outer_xy, raster_holes_xy = _extract_2d_contour_on_plane(verts_mm, faces, 0, 1, 2, grid_n=120)
    t_xz, outer_xz, raster_holes_xz = _extract_2d_contour_on_plane(verts_mm, faces, 0, 2, 1, grid_n=120)
    t_yz, outer_yz, raster_holes_yz = _extract_2d_contour_on_plane(verts_mm, faces, 1, 2, 0, grid_n=120)

    # True 3D sharp feature + silhouette edge projections (Visible solid + Hidden dashed!)
    vis_xy, hid_xy, _ = _extract_feature_and_silhouette_edges(
        verts_mm, faces, np.array([0.0, 0.0, 1.0]), np.array([1.0, 0.0, 0.0]), np.array([0.0, 1.0, 0.0])
    )
    vis_xz, hid_xz, _ = _extract_feature_and_silhouette_edges(
        verts_mm, faces, np.array([0.0, -1.0, 0.0]), np.array([1.0, 0.0, 0.0]), np.array([0.0, 0.0, 1.0])
    )
    vis_yz, hid_yz, _ = _extract_feature_and_silhouette_edges(
        verts_mm, faces, np.array([1.0, 0.0, 0.0]), np.array([0.0, 1.0, 0.0]), np.array([0.0, 0.0, 1.0])
    )

    # 4th Quadrant: Clean ISO 128 Hidden-Line-Removed (HLR) Isometric 3D View!
    iso_dir = np.array([1.0, -1.0, 0.82], dtype=np.float64)
    iso_dir /= np.linalg.norm(iso_dir)
    world_up = np.array([0.0, 0.0, 1.0], dtype=np.float64)
    iso_u = np.cross(world_up, iso_dir)
    iso_u /= np.linalg.norm(iso_u)
    iso_v = np.cross(iso_dir, iso_u)
    iso_v /= np.linalg.norm(iso_v)
    iso_vis, iso_hid, iso_span = _extract_feature_and_silhouette_edges(
        verts_mm, faces, iso_dir, iso_u, iso_v, sharp_deg=40.0, max_visible=1100, max_hidden=0, strict_hlr=True
    )

    # Merge true 3D detected circular holes/bosses with raster through-holes
    circ_3d = _detect_3d_circular_features(verts_mm, faces)

    def merge_holes(raster_list: List[Dict[str, Any]], det_3d: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        merged: List[Dict[str, Any]] = list(det_3d)
        for rh in raster_list:
            if rh["type"] != "circle":
                merged.append(rh)
                continue
            dup = any(
                m["type"] == "circle"
                and math.hypot(m["x"] - rh["x"], m["y"] - rh["y"]) < 1.5
                and abs(m["radius"] - rh["radius"]) < 1.2
                for m in merged
            )
            if not dup:
                merged.append(rh)
        return merged

    holes_xy = merge_holes(raster_holes_xy, circ_3d["top_xy"])
    holes_xz = merge_holes(raster_holes_xz, circ_3d["front_xz"])
    holes_yz = merge_holes(raster_holes_yz, circ_3d["side_yz"])

    sec_aa = _slice_stl_plane_segments(verts_mm, faces, slice_axis=2, ax_u=0, ax_v=1, plane_val=0.0)
    sec_bb = _slice_stl_plane_segments(verts_mm, faces, slice_axis=1, ax_u=0, ax_v=2, plane_val=0.0)
    sec_cc = _slice_stl_plane_segments(verts_mm, faces, slice_axis=0, ax_u=1, ax_v=2, plane_val=0.0)

    m_aa = _measure_section_metrics(sec_aa, 0.0)
    m_bb = _measure_section_metrics(sec_bb, 0.0)
    m_cc = _measure_section_metrics(sec_cc, 0.0)

    c_xy, p_xy, g_xy, next_idx = _annotate_view_metrology("top_xy", "Chiếu bằng (XY)", holes_xy, L, W, 1)
    c_xz, p_xz, g_xz, next_idx = _annotate_view_metrology("front_xz", "Chiếu đứng (XZ)", holes_xz, L, H, next_idx)
    c_yz, p_yz, g_yz, _ = _annotate_view_metrology("side_yz", "Chiếu cạnh (YZ)", holes_yz, W, H, next_idx)

    steps_xy = _extract_key_step_dims(vis_xy, L, W)
    steps_xz = _extract_key_step_dims(vis_xz, L, H)
    steps_yz = _extract_key_step_dims(vis_yz, W, H)

    all_holes = c_xy + c_xz + c_yz
    wall_mins = [m["min_wall_mm"] for m in (m_aa, m_bb, m_cc) if m["min_wall_mm"] is not None]
    wall_noms = [m["nominal_wall_mm"] for m in (m_aa, m_bb, m_cc) if m["nominal_wall_mm"] is not None]

    areas = {"top_xy": L * W, "front_xz": L * H, "side_yz": W * H}
    primary_view = max(areas.items(), key=lambda kv: kv[1])[0]

    return {
        "dims_mm": [L, W, H],
        "primary_view": primary_view,
        "hole_table": all_holes,
        "iso_3d": {
            "label": "Hình chiếu trục đo 3D (Isometric)",
            "span_mm": iso_span,
            "visible_edges": iso_vis,
            "hidden_edges": iso_hid,
        },
        "manufacturing": {
            "tolerance_class": "ISO 2768-mK",
            "tolerance_mm": 0.15,
            "min_wall_mm": round(min(wall_mins), 2) if wall_mins else None,
            "nominal_wall_mm": round(float(np.median(wall_noms)), 2) if wall_noms else None,
            "hole_count": len(all_holes),
            "pitch_count": len(p_xy) + len(p_xz) + len(p_yz),
        },
        "views": {
            "top_xy": {
                "id": "top_xy",
                "label": "Hình chiếu bằng (XY)",
                "section_label": "Mặt cắt A-A (Z = 0)",
                "axes": ["X", "Y"],
                "span_mm": [L, W],
                "thickness_mm": t_xy,
                "outer": outer_xy,
                "visible_edges": vis_xy,
                "hidden_edges": hid_xy,
                "step_dims": steps_xy,
                "holes": holes_xy,
                "hole_callouts": c_xy,
                "hole_groups": g_xy,
                "hole_pitches": p_xy,
                "section_segments": sec_aa,
                "section_metrics": m_aa,
            },
            "front_xz": {
                "id": "front_xz",
                "label": "Hình chiếu đứng (XZ)",
                "section_label": "Mặt cắt B-B (Y = 0)",
                "axes": ["X", "Z"],
                "span_mm": [L, H],
                "thickness_mm": t_xz,
                "outer": outer_xz,
                "visible_edges": vis_xz,
                "hidden_edges": hid_xz,
                "step_dims": steps_xz,
                "holes": holes_xz,
                "hole_callouts": c_xz,
                "hole_groups": g_xz,
                "hole_pitches": p_xz,
                "section_segments": sec_bb,
                "section_metrics": m_bb,
            },
            "side_yz": {
                "id": "side_yz",
                "label": "Hình chiếu cạnh (YZ)",
                "section_label": "Mặt cắt C-C (X = 0)",
                "axes": ["Y", "Z"],
                "span_mm": [W, H],
                "thickness_mm": t_yz,
                "outer": outer_yz,
                "visible_edges": vis_yz,
                "hidden_edges": hid_yz,
                "step_dims": steps_yz,
                "holes": holes_yz,
                "hole_callouts": c_yz,
                "hole_groups": g_yz,
                "hole_pitches": p_yz,
                "section_segments": sec_cc,
                "section_metrics": m_cc,
            },
        },
    }


def build_technical_drawing_from_mesh(
    vertices_flat: List[float], indices_flat: List[int]
) -> Dict[str, Any]:
    """Generate the exact same 4-quadrant (3 Views + 3D Isometric + Dimensions) drawing for ANY custom CAD part."""
    verts_raw = np.asarray(vertices_flat, dtype=np.float64).reshape(-1, 3)
    faces_raw = np.asarray(indices_flat, dtype=np.int32).reshape(-1, 3)
    # Weld per-face duplicated vertices (e.g. from OpenCascade B-Rep tessellation) so sharp edges connect cleanly
    quant = np.round(verts_raw * 1000.0).astype(np.int64)
    _, unique_idx, inv = np.unique(quant, axis=0, return_index=True, return_inverse=True)
    verts = verts_raw[unique_idx]
    faces = inv[faces_raw].astype(np.int32)
    # Remove degenerate triangles if any
    valid = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 2] != faces[:, 0])
    faces = faces[valid]
    vmin = verts.min(axis=0)
    vmax = verts.max(axis=0)
    verts_centered = verts - 0.5 * (vmin + vmax)
    return _extract_3view_and_sections(verts_centered, faces)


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


_MICRODUCK_CAD_CACHE: Dict[str, Tuple[List[Dict[str, Any]], Dict[str, Dict[str, Any]]]] = {}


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
                "mjcfSourceTemplateId": "microduck_official",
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

    # 6. Build or reuse cached authentic Tab 1 (3-View + 3 Cross-Sections) & Tab 2 (SolidWorks 3D)
    #    CadPartDocument entries (invariant across poses -> switching STAND/SIT/INIT/FOLD is instant!)
    if project_root in _MICRODUCK_CAD_CACHE:
        cad_parts, cached_uprights = _MICRODUCK_CAD_CACHE[project_root]
        unique_meshes_encoded.update(cached_uprights)
    else:
        cad_parts = []
        cached_uprights: Dict[str, Dict[str, Any]] = {}
        item_by_mesh: Dict[str, Dict[str, Any]] = {}
        gid_by_mesh: Dict[str, int] = {}
        for gid, it in zip(visual_gids, items):
            mk = it["mesh_key"]
            if mk not in item_by_mesh:
                item_by_mesh[mk] = it
                gid_by_mesh[mk] = gid

        def _build_sketch_entities(prefix: str, outer_pts: List[List[float]], holes: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
            ents: List[Dict[str, Any]] = [
                {
                    "id": f"stl_outer_{prefix}",
                    "type": "polygon",
                    "op": "add",
                    "points": outer_pts,
                }
            ]
            for hi, hole in enumerate(holes):
                ents.append({"id": f"stl_hole_{prefix}_{hi}", "op": "cut", **hole})
            return ents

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
            verts_world_centered = (verts_mm - mesh_local_centers_mm[mid]) @ rot.T

            ortho = _extract_3view_and_sections(verts_world_centered, faces)
            views = ortho["views"]
            primary_key = ortho["primary_view"]
            primary_view = views[primary_key]
            if len(primary_view["outer"]) < 3:
                continue

            sketches: List[Dict[str, Any]] = []
            for vkey in ("top_xy", "front_xz", "side_yz"):
                vd = views[vkey]
                if len(vd["outer"]) >= 3:
                    sketches.append(
                        {
                            "id": f"sk_{mname}_{vkey}",
                            "name": vd["label"],
                            "entities": _build_sketch_entities(f"{mname[:8]}_{vkey}", vd["outer"], vd["holes"]),
                        }
                    )
            if not sketches:
                continue

            primary_sketch_id = f"sk_{mname}_{primary_key}"
            if not any(s["id"] == primary_sketch_id for s in sketches):
                primary_sketch_id = sketches[0]["id"]
            thickness_mm = float(primary_view["thickness_mm"])

            physics = _compute_stl_physics(verts_world_centered, faces, float(it["mass_g"]))
            upright_key = f"{mname}__upright"
            enc_up = _encode_mesh_b64(verts_world_centered, faces)
            unique_meshes_encoded[upright_key] = enc_up
            cached_uprights[upright_key] = enc_up
            _UPRIGHT_MESH_CACHE[("microduck_official", upright_key)] = (verts_world_centered, faces)

            label_base = MICRODUCK_MESH_META.get(mname, (mname, "frame", 2.0, 0.0))[0]
            is_tpu = "soft" in mname or "sole" in mname
            dim_w, dim_d, dim_h = physics["dimensions_mm"]

            cad_parts.append(
                {
                    "id": f"md_stl_{mname}",
                    "name": label_base,
                    "color": it["color"],
                    "mjcfSourceTemplateId": "microduck_official",
                    "importedMeshKey": upright_key,
                    "useImportedMesh": True,
                    "sketches": sketches,
                    "activeSketchId": primary_sketch_id,
                    "features": [
                        {
                            "id": f"f_ext_{mname}",
                            "name": f"Đùn từ biên dạng 2D ({min(thickness_mm, 12.0):.1f}mm)",
                            "type": "extrude_boss",
                            "sketch_id": primary_sketch_id,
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
                    "stlOrthoViews": ortho,
                    "stlDrawing2D": {
                        "outer_loop": primary_view["outer"],
                        "inner_loops": [h["points"] for h in primary_view["holes"] if h["type"] == "polygon"],
                        "holes": [
                            {"x": h["x"], "y": h["y"], "diameter_mm": round(h["radius"] * 2.0, 2)}
                            for h in primary_view["holes"]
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
        _MICRODUCK_CAD_CACHE[project_root] = (cad_parts, cached_uprights)

    return {
        "template_id": "microduck_official",
        "name": "Pollen Robotics MicroDuck (Chính hãng GitHub)",
        "source_url": "https://github.com/pollen-robotics/microduck_rl",
        "license": "STL Meshes: CC BY-NC-SA 4.0 (Pollen Robotics)",
        "folder": "library/templates/microduck",
        "origin": "builtin",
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


_URDF_CAD_CACHE: Dict[str, Tuple[List[Dict[str, Any]], Dict[str, Dict[str, Any]]]] = {}
_URDF_STL_CACHE: Dict[str, Tuple[np.ndarray, np.ndarray, np.ndarray, Tuple[float, float, float], Dict[str, Any]]] = {}


def _load_stl_welded_mm(stl_path: Path, scale_to_mm: float = 1000.0) -> Tuple[np.ndarray, np.ndarray]:
    """
    Fast vectorized binary/ASCII STL loader with 0.01 mm vertex welding so
    shared edges are connected for crisp feature/silhouette extraction & 3D hole detection.
    """
    raw = stl_path.read_bytes()
    tris: np.ndarray | None = None
    if len(raw) >= 84:
        n_tri = struct.unpack("<I", raw[80:84])[0]
        if 84 + n_tri * 50 == len(raw) and n_tri > 0:
            dt = np.dtype([("n", "<f4", (3,)), ("v", "<f4", (3, 3)), ("a", "<u2")])
            arr = np.frombuffer(raw[84 : 84 + n_tri * 50], dtype=dt)
            tris = arr["v"].astype(np.float64) * scale_to_mm

    if tris is None:
        # ASCII STL fallback
        pts: List[List[float]] = []
        for line in raw.decode("utf-8", errors="ignore").splitlines():
            s = line.strip()
            if s.lower().startswith("vertex "):
                parts = s.split()
                if len(parts) >= 4:
                    pts.append([float(parts[1]) * scale_to_mm, float(parts[2]) * scale_to_mm, float(parts[3]) * scale_to_mm])
        n_tri = len(pts) // 3
        if n_tri == 0:
            raise ValueError(f"File STL rỗng hoặc không đọc được: {stl_path.name}")
        tris = np.asarray(pts[: n_tri * 3], dtype=np.float64).reshape(n_tri, 3, 3)

    verts_raw = tris.reshape(-1, 3)
    q = np.round(verts_raw * 100.0).astype(np.int64)
    _, unique_idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    verts = verts_raw[unique_idx]
    faces = inv.reshape(-1, 3).astype(np.int32)
    valid = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 2] != faces[:, 0])
    faces = faces[valid]
    return verts, faces


def _resolve_urdf_mesh_path(tpl_dir: Path, raw_filename: str, stl_index: Dict[str, Path]) -> Path | None:
    cleaned = raw_filename.strip()
    if cleaned.startswith("package://"):
        # Strip package://<pkg_name>/
        rest = cleaned[len("package://") :]
        if "/" in rest:
            rest = rest.split("/", 1)[1]
        cand = tpl_dir / rest
        if cand.is_file():
            return cand
        base = Path(rest).name.lower()
        return stl_index.get(base)
    cand = tpl_dir / cleaned
    if cand.is_file():
        return cand
    return stl_index.get(Path(cleaned).name.lower())


def _parse_vec(text: str | None, default: Tuple[float, float, float]) -> np.ndarray:
    if not text:
        return np.array(default, dtype=np.float64)
    parts = [float(x) for x in text.strip().split()]
    if len(parts) < 3:
        return np.array(default, dtype=np.float64)
    return np.array(parts[:3], dtype=np.float64)


def _urdf_origin_matrix(origin_el: ET.Element | None) -> np.ndarray:
    T = np.eye(4, dtype=np.float64)
    if origin_el is None:
        return T
    xyz = _parse_vec(origin_el.attrib.get("xyz"), (0.0, 0.0, 0.0))
    rpy = _parse_vec(origin_el.attrib.get("rpy"), (0.0, 0.0, 0.0))
    T[:3, :3] = Rotation.from_euler("xyz", rpy, degrees=False).as_matrix()
    T[:3, 3] = xyz
    return T


def _load_urdf_template(
    tpl_dir: Path,
    entry_urdf: Path,
    template_id: str,
    origin: str,
    manifest: Dict[str, Any],
    pose: str = "STAND",
) -> Dict[str, Any]:
    """
    Universal ROS2 / SolidWorks URDF + STL robot loader for RoboCAD Studio.
    Solves exact 3D Forward Kinematics for any named pose, builds 3-view + 3D Isometric
    + 3-section ISO manufacturing drawings for Tab 1 & Tab 2, and full 3D assembly + wiring for Tab 3.
    """
    tree = ET.parse(entry_urdf)
    root = tree.getroot()

    stl_index: Dict[str, Path] = {}
    for p in tpl_dir.rglob("*"):
        if p.is_file() and p.suffix.lower() == ".stl":
            stl_index[p.name.lower()] = p

    links: Dict[str, Dict[str, Any]] = {}
    for link_el in root.findall("link"):
        lname = link_el.attrib.get("name", "").strip()
        if not lname:
            continue
        mass_kg = 0.05
        inert_el = link_el.find("inertial")
        if inert_el is not None:
            m_el = inert_el.find("mass")
            if m_el is not None and m_el.attrib.get("value"):
                try:
                    mass_kg = max(0.001, float(m_el.attrib["value"]))
                except ValueError:
                    pass
        vis_el = link_el.find("visual")
        mesh_path: Path | None = None
        vis_T = np.eye(4, dtype=np.float64)
        scale_vec = np.array([1.0, 1.0, 1.0], dtype=np.float64)
        rgba = np.array([0.55, 0.62, 0.72, 1.0], dtype=np.float64)
        if vis_el is not None:
            vis_T = _urdf_origin_matrix(vis_el.find("origin"))
            geom_el = vis_el.find("geometry")
            if geom_el is not None:
                mesh_el = geom_el.find("mesh")
                if mesh_el is not None and mesh_el.attrib.get("filename"):
                    mesh_path = _resolve_urdf_mesh_path(tpl_dir, mesh_el.attrib["filename"], stl_index)
                    if mesh_el.attrib.get("scale"):
                        scale_vec = _parse_vec(mesh_el.attrib.get("scale"), (1.0, 1.0, 1.0))
            mat_el = vis_el.find("material")
            if mat_el is not None:
                col_el = mat_el.find("color")
                if col_el is not None and col_el.attrib.get("rgba"):
                    parts = [float(x) for x in col_el.attrib["rgba"].strip().split()]
                    if len(parts) >= 3:
                        rgba = np.array(parts[:4] if len(parts) >= 4 else parts[:3] + [1.0], dtype=np.float64)
        links[lname] = {
            "name": lname,
            "mass_kg": mass_kg,
            "mesh_path": mesh_path,
            "vis_T": vis_T,
            "scale_vec": scale_vec,
            "rgba": rgba,
        }

    # Deduplicate joints by child link (keeping last definition — fixes SW2URDF duplicate lid_joint quirk!)
    joints_by_child: Dict[str, Dict[str, Any]] = {}
    revolute_count = 0
    for j_el in root.findall("joint"):
        jname = j_el.attrib.get("name", "").strip()
        jtype = j_el.attrib.get("type", "fixed").strip().lower()
        p_el = j_el.find("parent")
        c_el = j_el.find("child")
        if p_el is None or c_el is None:
            continue
        parent = p_el.attrib.get("link", "").strip()
        child = c_el.attrib.get("link", "").strip()
        if not parent or not child:
            continue
        j_T = _urdf_origin_matrix(j_el.find("origin"))
        axis = _parse_vec(j_el.find("axis").attrib.get("xyz") if j_el.find("axis") is not None else None, (0.0, 0.0, 1.0))
        joints_by_child[child] = {
            "name": jname,
            "type": jtype,
            "parent": parent,
            "child": child,
            "T": j_T,
            "axis": axis,
        }
    revolute_count = sum(1 for j in joints_by_child.values() if j["type"] in ("revolute", "continuous", "prismatic"))

    poses_map: Dict[str, Dict[str, float]] = manifest.get("poses") or {"ZERO": {}}
    available_poses = list(manifest.get("available_poses") or poses_map.keys() or ["ZERO"])
    chosen_pose = pose if pose in poses_map else (available_poses[0] if available_poses else "ZERO")
    q_map: Dict[str, float] = {k: float(v) for k, v in (poses_map.get(chosen_pose) or {}).items()}

    # Solve exact 3D Forward Kinematics tree (meters)
    world_T: Dict[str, np.ndarray] = {}

    def _compute_world_T(lname: str, visiting: set[str]) -> np.ndarray:
        if lname in world_T:
            return world_T[lname]
        if lname in visiting:
            return np.eye(4, dtype=np.float64)
        j = joints_by_child.get(lname)
        if j is None:
            world_T[lname] = np.eye(4, dtype=np.float64)
            return world_T[lname]
        visiting.add(lname)
        T_parent = _compute_world_T(j["parent"], visiting)
        T_joint = j["T"].copy()
        q_val = q_map.get(j["name"], 0.0)
        if abs(q_val) > 1e-9 and j["type"] in ("revolute", "continuous"):
            ax = j["axis"]
            norm = float(np.linalg.norm(ax))
            if norm > 1e-9:
                R_q = np.eye(4, dtype=np.float64)
                R_q[:3, :3] = Rotation.from_rotvec((ax / norm) * q_val).as_matrix()
                T_joint = T_joint @ R_q
        elif abs(q_val) > 1e-9 and j["type"] == "prismatic":
            ax = j["axis"]
            norm = float(np.linalg.norm(ax))
            if norm > 1e-9:
                T_p = np.eye(4, dtype=np.float64)
                T_p[:3, 3] = (ax / norm) * q_val
                T_joint = T_joint @ T_p
        T_res = T_parent @ T_joint
        world_T[lname] = T_res
        return T_res

    for lname in links:
        _compute_world_T(lname, set())

    # Load unique STL meshes (welded mm)
    part_labels: Dict[str, str] = manifest.get("part_labels") or {}
    part_colors: Dict[str, str] = manifest.get("part_colors") or {}

    loaded_stls: Dict[str, Tuple[np.ndarray, np.ndarray, np.ndarray, Tuple[float, float, float]]] = {}
    unique_meshes_encoded: Dict[str, Dict[str, Any]] = {}

    for lname, linfo in links.items():
        mp: Path | None = linfo["mesh_path"]
        if mp is None or not mp.is_file():
            continue
        mkey = mp.stem.lower()
        if mkey not in loaded_stls:
            cache_k = f"{str(mp.resolve())}|{linfo['scale_vec'].tolist()}"
            if cache_k in _URDF_STL_CACHE:
                verts_mm, faces, center_mm, dims_t, enc = _URDF_STL_CACHE[cache_k]
            else:
                verts_mm, faces = _load_stl_welded_mm(mp, scale_to_mm=1000.0)
                verts_mm = verts_mm * linfo["scale_vec"]
                vmin, vmax = verts_mm.min(axis=0), verts_mm.max(axis=0)
                center_mm = (vmin + vmax) * 0.5
                dims = vmax - vmin
                dims_t = (round(float(dims[0]), 2), round(float(dims[1]), 2), round(float(dims[2]), 2))
                enc = _encode_mesh_b64(verts_mm - center_mm, faces)
                _URDF_STL_CACHE[cache_k] = (verts_mm, faces, center_mm, dims_t, enc)
            loaded_stls[mkey] = (verts_mm, faces, center_mm, dims_t)
            unique_meshes_encoded[mkey] = enc

    if not loaded_stls:
        raise ValueError(f"File URDF '{entry_urdf.name}' không có mesh STL hợp lệ nào.")

    # Compute global bounding box for Z=0 floor grounding
    global_min = np.array([1e9, 1e9, 1e9], dtype=np.float64)
    global_max = np.array([-1e9, -1e9, -1e9], dtype=np.float64)
    link_vis_world: Dict[str, Tuple[np.ndarray, np.ndarray]] = {}
    for lname, linfo in links.items():
        mp = linfo["mesh_path"]
        if mp is None:
            continue
        mkey = mp.stem.lower()
        if mkey not in loaded_stls:
            continue
        verts_mm, _, _, _ = loaded_stls[mkey]
        T_vis_w = world_T[lname] @ linfo["vis_T"]
        rot = T_vis_w[:3, :3]
        pos_mm = T_vis_w[:3, 3] * 1000.0
        link_vis_world[lname] = (rot, pos_mm)
        # Fast global bbox from 8 local corners or sampled verts
        step = max(1, verts_mm.shape[0] // 2000)
        wverts = (verts_mm[::step] @ rot.T) + pos_mm
        global_min = np.minimum(global_min, wverts.min(axis=0))
        global_max = np.maximum(global_max, wverts.max(axis=0))

    z_shift_mm = -float(global_min[2])

    # Build Tab 3 assembly items
    items: List[Dict[str, Any]] = []
    uid_by_link: Dict[str, str] = {}
    for idx, (lname, linfo) in enumerate(links.items()):
        mp = linfo["mesh_path"]
        if mp is None:
            continue
        mkey = mp.stem.lower()
        if mkey not in loaded_stls or lname not in link_vis_world:
            continue
        _, _, center_mm, (dx, dy, dz) = loaded_stls[mkey]
        rot, pos_mm = link_vis_world[lname]
        world_center_mm = pos_mm + (rot @ center_mm)
        world_center_mm[2] += z_shift_mm
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            ex, ey, ez = Rotation.from_matrix(rot).as_euler("XYZ", degrees=True)
        cat = "sensor" if ("lidar" in lname or "camera" in lname) else "frame"
        uid = f"urdf_{template_id[:8]}_{idx}_{lname[:16]}"
        uid_by_link[lname] = uid
        items.append(
            {
                "uid": uid,
                "source": "hardware",
                "ref_id": f"mjcf_{template_id}_{mkey}",
                "mjcfSourceTemplateId": template_id,
                "mesh_key": mkey,
                "body_name": lname,
                "name": part_labels.get(lname) or lname.replace("_", " ").title(),
                "category": cat,
                "pos_mm": [round(float(v), 2) for v in world_center_mm],
                "rot_deg": [round(float(ex), 3), round(float(ey), 3), round(float(ez), 3)],
                "dimensions_mm": {"length": dx, "width": dy, "height": dz},
                "mass_g": round(float(linfo["mass_kg"]) * 1000.0, 1),
                "heat_w": 1.8 if "lidar" in lname else (0.6 if "camera" in lname else (5.0 if "chassis" in lname else 0.0)),
                "unit_price_usd": 85.0 if "lidar" in lname else (25.0 if "camera" in lname else (18.0 if "chassis" in lname else 6.0)),
                "color": part_colors.get(lname) or _rgba_to_hex(linfo["rgba"]),
                "locked": False,
                "hidden": False,
                "transparent": False,
            }
        )

    # Build Tab 1 & Tab 2 pose-independent CAD parts (3-view + 3D Isometric + 3-section + hole callouts)
    if template_id in _URDF_CAD_CACHE:
        cad_parts, cached_upright_encoded = _URDF_CAD_CACHE[template_id]
        unique_meshes_encoded.update(cached_upright_encoded)
    else:
        priority_links: List[str] = list(manifest.get("cad_priority_links") or [])
        if not priority_links:
            priority_links = sorted(
                [ln for ln in links if links[ln]["mesh_path"] is not None],
                key=lambda ln: (
                    loaded_stls[links[ln]["mesh_path"].stem.lower()][3][0]
                    * loaded_stls[links[ln]["mesh_path"].stem.lower()][3][1]
                    * loaded_stls[links[ln]["mesh_path"].stem.lower()][3][2]
                ),
                reverse=True,
            )[:16]

        cad_parts = []
        cached_upright_encoded = {}
        seen_mkeys: set[str] = set()
        for lname in priority_links:
            if lname not in links or links[lname]["mesh_path"] is None:
                continue
            mkey = links[lname]["mesh_path"].stem.lower()
            if mkey in seen_mkeys or mkey not in loaded_stls:
                continue
            seen_mkeys.add(mkey)
            verts_mm, faces, center_mm, _ = loaded_stls[mkey]
            # Keep link in its native CAD local upright orientation (centered at origin)
            verts_centered = verts_mm - center_mm
            ortho = _extract_3view_and_sections(verts_centered, faces)
            views = ortho["views"]
            pk = ortho["primary_view"]
            pv = views[pk]
            if len(pv["outer"]) < 3:
                continue
            sketches = []
            for vk in ("top_xy", "front_xz", "side_yz"):
                vd = views[vk]
                if len(vd["outer"]) >= 3:
                    ents = [{"id": f"stl_o_{vk}", "type": "polygon", "op": "add", "points": vd["outer"]}]
                    for hi, h in enumerate(vd["holes"]):
                        ents.append({"id": f"stl_h_{vk}_{hi}", "op": "cut", **h})
                    sketches.append({"id": f"sk_{mkey}_{vk}", "name": vd["label"], "entities": ents})
            if not sketches:
                continue
            primary_sk = f"sk_{mkey}_{pk}"
            if not any(s["id"] == primary_sk for s in sketches):
                primary_sk = sketches[0]["id"]
            mass_g = round(float(links[lname]["mass_kg"]) * 1000.0, 1)
            physics = _compute_stl_physics(verts_centered, faces, mass_g)
            upright_key = f"{mkey}__upright"
            enc = _encode_mesh_b64(verts_centered, faces)
            cached_upright_encoded[upright_key] = enc
            unique_meshes_encoded[upright_key] = enc
            _UPRIGHT_MESH_CACHE[(template_id, upright_key)] = (verts_centered, faces)
            cad_parts.append(
                {
                    "id": f"tpl_stl_{mkey}",
                    "name": part_labels.get(lname) or lname.replace("_", " ").title(),
                    "color": part_colors.get(lname) or _rgba_to_hex(links[lname]["rgba"]),
                    "mjcfSourceTemplateId": template_id,
                    "importedMeshKey": upright_key,
                    "useImportedMesh": True,
                    "sketches": sketches,
                    "activeSketchId": primary_sk,
                    "features": [
                        {
                            "id": f"f_ext_{mkey}",
                            "name": f"Đùn từ biên dạng 2D ({min(float(pv['thickness_mm']), 12.0):.1f}mm)",
                            "type": "extrude_boss",
                            "sketch_id": primary_sk,
                            "plane": "XY",
                            "height_mm": round(min(float(pv["thickness_mm"]), 12.0), 2),
                            "z_offset_mm": 0,
                            "symmetric": False,
                            "apply_sketch_cuts": True,
                        }
                    ],
                    "placedAccessories": [],
                    "materialId": "PETG_Tough",
                    "process": "3d_print_fdm",
                    "infill": 0.4,
                    "orientation": "XY",
                    "applyTolerance": True,
                    "kerfMm": 0.15,
                    "nozzleMm": 0.4,
                    "toolDiameterMm": 3.175,
                    "stlPhysics": physics,
                    "stlOrthoViews": ortho,
                }
            )
        _URDF_CAD_CACHE[template_id] = (cad_parts, cached_upright_encoded)

    # Optional 3D wiring harness routes from manifest
    wires: List[Dict[str, Any]] = []
    for wi, wspec in enumerate(manifest.get("wires") or []):
        f_uid = uid_by_link.get(str(wspec.get("from_link", "")))
        t_uid = uid_by_link.get(str(wspec.get("to_link", "")))
        if f_uid and t_uid and f_uid != t_uid:
            wires.append(
                {
                    "uid": f"w_{template_id[:6]}_{wi}",
                    "name": str(wspec.get("name") or f"Wire {wi + 1}"),
                    "wire_type": str(wspec.get("wire_type") or "servo_bus"),
                    "from_uid": f_uid,
                    "to_uid": t_uid,
                    "color": str(wspec.get("color") or "#f97316"),
                    "diameter_mm": float(wspec.get("diameter_mm", 2.0)),
                    "slack_mm": float(wspec.get("slack_mm", 14.0)),
                }
            )

    total_mass_g = round(sum(float(it["mass_g"]) for it in items), 1)
    size_mm = [round(float(v), 1) for v in (global_max - global_min)]
    return {
        "template_id": template_id,
        "name": str(manifest.get("name") or template_id),
        "source_url": str(manifest.get("source_url") or ""),
        "license": str(manifest.get("license") or ""),
        "origin": origin,
        "pose": chosen_pose,
        "available_poses": available_poses,
        "summary": {
            "part_count": len(items),
            "cad_part_count": len(cad_parts),
            "unique_mesh_count": len(unique_meshes_encoded),
            "joint_count": revolute_count,
            "servo_count": revolute_count,
            "bearing_count": 0,
            "wire_count": len(wires),
            "total_mass_g": total_mass_g,
            "dimensions_mm": {"length": size_mm[0], "width": size_mm[1], "height": size_mm[2]},
        },
        "meshes": unique_meshes_encoded,
        "cadParts": cad_parts,
        "assemblyItems": items,
        "assemblyWires": wires,
    }


def _find_entry_xml(tpl_dir: Path, preferred: str | None = None) -> Path | None:
    if preferred:
        cand = tpl_dir / preferred
        if cand.is_file():
            return cand
    # Prefer MJCF scene*.xml / robot*.xml, or ROS2 .urdf
    xmls = sorted(tpl_dir.rglob("*.xml"))
    urdfs = sorted(tpl_dir.rglob("*.urdf"))
    for pat in ("scene_walk.xml", "scene.xml", "robot_walk.xml", "robot.xml"):
        for x in xmls:
            if x.name.lower() == pat:
                return x
    for x in xmls:
        if "scene" in x.name.lower():
            return x
    if urdfs:
        return urdfs[0]
    if xmls:
        return xmls[0]
    return None


def discover_mjcf_templates(builtin_dir: Path, imported_dir: Path) -> List[Dict[str, Any]]:
    """Discover all MJCF robot template packages neatly separated in library/templates and workspace/imported_templates."""
    results: List[Dict[str, Any]] = []
    for origin, root, rel_prefix in (
        ("builtin", builtin_dir, "library/templates"),
        ("imported", imported_dir, "workspace/imported_templates"),
    ):
        if not root.is_dir():
            continue
        for sub in sorted(root.iterdir()):
            if not sub.is_dir():
                continue
            manifest_path = sub / "template.json"
            manifest: Dict[str, Any] = {}
            if manifest_path.is_file():
                try:
                    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError):
                    manifest = {}
            entry_xml = _find_entry_xml(sub, manifest.get("entry_xml"))
            if entry_xml is None:
                continue
            tid = str(manifest.get("id") or sub.name)
            results.append(
                {
                    "id": tid,
                    "slug": sub.name,
                    "name": str(manifest.get("name") or sub.name.replace("_", " ").title()),
                    "subtitle": str(manifest.get("subtitle") or f"Gói MJCF/STL tại {rel_prefix}/{sub.name}"),
                    "badge": str(manifest.get("badge") or ("CHÍNH HÃNG STL" if origin == "builtin" else "ĐÃ IMPORT")),
                    "origin": origin,
                    "folder": f"{rel_prefix}/{sub.name}",
                    "entry_xml": str(entry_xml.relative_to(sub)).replace("\\", "/"),
                    "default_pose": str(manifest.get("default_pose") or "STAND"),
                    "available_poses": manifest.get("available_poses") or ["DEFAULT"],
                    "source_url": manifest.get("source_url") or "",
                    "license": manifest.get("license") or "",
                    "description": str(manifest.get("description") or f"Bộ mẫu robot MJCF + STL nhập từ {entry_xml.name}"),
                    "stats": manifest.get("stats") or {},
                }
            )
    return results


@lru_cache(maxsize=16)
def load_generic_mjcf_template(template_dir_str: str, template_id: str, origin: str, pose: str = "DEFAULT") -> Dict[str, Any]:
    """Load any user-imported MJCF + STL robot folder into RoboCAD Studio with 3-view/3-section Tab 1 + Tab 2 + Tab 3."""
    tpl_dir = Path(template_dir_str)
    manifest_path = tpl_dir / "template.json"
    manifest: Dict[str, Any] = {}
    if manifest_path.is_file():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            manifest = {}

    entry_xml = _find_entry_xml(tpl_dir, manifest.get("entry_xml"))
    if entry_xml is None:
        raise FileNotFoundError(f"Không tìm thấy file MJCF (.xml) hoặc URDF (.urdf) trong {tpl_dir}")

    if entry_xml.suffix.lower() == ".urdf":
        return _load_urdf_template(tpl_dir, entry_xml, template_id, origin, manifest, pose=pose)

    model = mujoco.MjModel.from_xml_path(str(entry_xml))
    data = mujoco.MjData(model)

    available_poses: List[str] = []
    for kid in range(model.nkey):
        kname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_KEY, kid)
        if kname:
            available_poses.append(kname)

    chosen_pose = pose
    if available_poses:
        key_id = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_KEY, pose)
        if key_id < 0:
            key_id = 0
            chosen_pose = available_poses[0]
        mujoco.mj_resetDataKeyframe(model, data, key_id)
    else:
        chosen_pose = "DEFAULT"
    mujoco.mj_forward(model, data)

    # Prefer visual group==2 mesh geoms; fall back to all mesh geoms if model doesn't tag group=2
    visual_gids = [
        gid for gid in range(model.ngeom)
        if model.geom_type[gid] == mujoco.mjtGeom.mjGEOM_MESH and model.geom_group[gid] == 2
    ]
    if not visual_gids:
        visual_gids = [
            gid for gid in range(model.ngeom)
            if model.geom_type[gid] == mujoco.mjtGeom.mjGEOM_MESH
        ]
    if not visual_gids:
        raise ValueError("File MJCF không có mesh hình học 3D nào.")

    unique_meshes_encoded: Dict[str, Dict[str, Any]] = {}
    mesh_local_centers_mm: Dict[int, np.ndarray] = {}
    mesh_dims_mm: Dict[int, Tuple[float, float, float]] = {}

    for gid in visual_gids:
        mid = int(model.geom_dataid[gid])
        if mid in mesh_local_centers_mm:
            continue
        mname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_MESH, mid) or f"mesh_{mid}"
        vadr, vnum = int(model.mesh_vertadr[mid]), int(model.mesh_vertnum[mid])
        fadr, fnum = int(model.mesh_faceadr[mid]), int(model.mesh_facenum[mid])
        verts_mm = model.mesh_vert[vadr : vadr + vnum].astype(np.float64) * 1000.0
        faces = model.mesh_face[fadr : fadr + fnum]
        vmin, vmax = verts_mm.min(axis=0), verts_mm.max(axis=0)
        center_mm = (vmin + vmax) * 0.5
        dims = vmax - vmin
        mesh_local_centers_mm[mid] = center_mm
        mesh_dims_mm[mid] = (round(float(dims[0]), 2), round(float(dims[1]), 2), round(float(dims[2]), 2))
        unique_meshes_encoded[mname] = _encode_mesh_b64(verts_mm - center_mm, faces)

    global_min = np.array([1e9, 1e9, 1e9], dtype=np.float64)
    global_max = np.array([-1e9, -1e9, -1e9], dtype=np.float64)
    for gid in visual_gids:
        mid = int(model.geom_dataid[gid])
        vadr, vnum = int(model.mesh_vertadr[mid]), int(model.mesh_vertnum[mid])
        verts_mm = model.mesh_vert[vadr : vadr + vnum].astype(np.float64) * 1000.0
        pos_mm = data.geom_xpos[gid].astype(np.float64) * 1000.0
        rot = data.geom_xmat[gid].reshape(3, 3)
        wverts = (verts_mm @ rot.T) + pos_mm
        global_min = np.minimum(global_min, wverts.min(axis=0))
        global_max = np.maximum(global_max, wverts.max(axis=0))

    z_shift_mm = -float(global_min[2])
    body_counts: Dict[int, int] = {}
    for gid in visual_gids:
        bid = int(model.geom_bodyid[gid])
        body_counts[bid] = body_counts.get(bid, 0) + 1

    items: List[Dict[str, Any]] = []
    seen_mesh_for_cad: Dict[str, Tuple[int, Dict[str, Any]]] = {}
    for gid in visual_gids:
        mid = int(model.geom_dataid[gid])
        bid = int(model.geom_bodyid[gid])
        mname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_MESH, mid) or f"mesh_{mid}"
        bname = mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_BODY, bid) or f"body_{bid}"
        rot = data.geom_xmat[gid].reshape(3, 3)
        world_center_mm = data.geom_xpos[gid].astype(np.float64) * 1000.0 + (rot @ mesh_local_centers_mm[mid])
        world_center_mm[2] += z_shift_mm
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            ex, ey, ez = Rotation.from_matrix(rot).as_euler("XYZ", degrees=True)
        matid = int(model.geom_matid[gid])
        rgba = model.mat_rgba[matid] if matid >= 0 else model.geom_rgba[gid]
        dx, dy, dz = mesh_dims_mm[mid]
        part_mass_g = round((float(model.body_mass[bid]) * 1000.0) / max(1, body_counts.get(bid, 1)), 1)
        it = {
            "uid": f"tpl_{template_id[:8]}_g{gid}_{mname[:14]}",
            "source": "hardware",
            "ref_id": f"mjcf_{template_id}_{mname}",
            "mjcfSourceTemplateId": template_id,
            "mesh_key": mname,
            "body_name": bname,
            "name": mname.replace("_", " ").title(),
            "category": "frame",
            "pos_mm": [round(float(v), 2) for v in world_center_mm],
            "rot_deg": [round(float(ex), 3), round(float(ey), 3), round(float(ez), 3)],
            "dimensions_mm": {"length": dx, "width": dy, "height": dz},
            "mass_g": part_mass_g,
            "heat_w": 0.0,
            "unit_price_usd": 2.0,
            "color": _rgba_to_hex(rgba),
            "locked": False,
            "hidden": False,
            "transparent": False,
        }
        items.append(it)
        if mname not in seen_mesh_for_cad:
            seen_mesh_for_cad[mname] = (gid, it)

    # Extract 3-view + 3-section CAD parts for up to 16 largest unique meshes
    cad_parts: List[Dict[str, Any]] = []
    ranked_meshes = sorted(
        seen_mesh_for_cad.items(),
        key=lambda kv: kv[1][1]["dimensions_mm"]["length"] * kv[1][1]["dimensions_mm"]["width"] * kv[1][1]["dimensions_mm"]["height"],
        reverse=True,
    )[:16]

    for mname, (gid, it) in ranked_meshes:
        mid = int(model.geom_dataid[gid])
        vadr, vnum = int(model.mesh_vertadr[mid]), int(model.mesh_vertnum[mid])
        fadr, fnum = int(model.mesh_faceadr[mid]), int(model.mesh_facenum[mid])
        verts_mm = model.mesh_vert[vadr : vadr + vnum].astype(np.float64) * 1000.0
        faces = model.mesh_face[fadr : fadr + fnum]
        rot = data.geom_xmat[gid].reshape(3, 3)
        verts_world_centered = (verts_mm - mesh_local_centers_mm[mid]) @ rot.T
        ortho = _extract_3view_and_sections(verts_world_centered, faces)
        views = ortho["views"]
        pk = ortho["primary_view"]
        pv = views[pk]
        if len(pv["outer"]) < 3:
            continue
        sketches = []
        for vk in ("top_xy", "front_xz", "side_yz"):
            vd = views[vk]
            if len(vd["outer"]) >= 3:
                ents = [{"id": f"stl_o_{vk}", "type": "polygon", "op": "add", "points": vd["outer"]}]
                for hi, h in enumerate(vd["holes"]):
                    ents.append({"id": f"stl_h_{vk}_{hi}", "op": "cut", **h})
                sketches.append({"id": f"sk_{mname}_{vk}", "name": vd["label"], "entities": ents})
        if not sketches:
            continue
        primary_sk = f"sk_{mname}_{pk}"
        if not any(s["id"] == primary_sk for s in sketches):
            primary_sk = sketches[0]["id"]
        physics = _compute_stl_physics(verts_world_centered, faces, float(it["mass_g"]))
        upright_key = f"{mname}__upright"
        unique_meshes_encoded[upright_key] = _encode_mesh_b64(verts_world_centered, faces)
        _UPRIGHT_MESH_CACHE[(template_id, upright_key)] = (verts_world_centered, faces)
        cad_parts.append(
            {
                "id": f"tpl_stl_{mname}",
                "name": it["name"],
                "color": it["color"],
                "mjcfSourceTemplateId": template_id,
                "importedMeshKey": upright_key,
                "useImportedMesh": True,
                "sketches": sketches,
                "activeSketchId": primary_sk,
                "features": [
                    {
                        "id": f"f_ext_{mname}",
                        "name": f"Đùn từ biên dạng 2D ({min(float(pv['thickness_mm']), 12.0):.1f}mm)",
                        "type": "extrude_boss",
                        "sketch_id": primary_sk,
                        "plane": "XY",
                        "height_mm": round(min(float(pv["thickness_mm"]), 12.0), 2),
                        "z_offset_mm": 0,
                        "symmetric": False,
                        "apply_sketch_cuts": True,
                    }
                ],
                "placedAccessories": [],
                "materialId": "PETG_Tough",
                "process": "3d_print_fdm",
                "infill": 0.35,
                "orientation": "XY",
                "applyTolerance": True,
                "kerfMm": 0.15,
                "nozzleMm": 0.4,
                "toolDiameterMm": 3.175,
                "stlPhysics": physics,
                "stlOrthoViews": ortho,
            }
        )

    total_mass_g = round(float(sum(model.body_mass[1:])) * 1000.0, 1)
    size_mm = [round(float(v), 1) for v in (global_max - global_min)]
    return {
        "template_id": template_id,
        "name": str(manifest.get("name") or template_id),
        "source_url": str(manifest.get("source_url") or ""),
        "license": str(manifest.get("license") or ""),
        "origin": origin,
        "pose": chosen_pose,
        "available_poses": available_poses or ["DEFAULT"],
        "summary": {
            "part_count": len(items),
            "cad_part_count": len(cad_parts),
            "unique_mesh_count": len(unique_meshes_encoded),
            "joint_count": max(0, int(model.njnt) - 1),
            "servo_count": 0,
            "bearing_count": 0,
            "wire_count": 0,
            "total_mass_g": total_mass_g,
            "dimensions_mm": {"length": size_mm[0], "width": size_mm[1], "height": size_mm[2]},
        },
        "meshes": unique_meshes_encoded,
        "cadParts": cad_parts,
        "assemblyItems": items,
        "assemblyWires": [],
    }


def import_mjcf_template_zip(
    imported_dir: Path,
    filename: str,
    content_base64: str,
    name: str | None = None,
    source_url: str = "",
) -> Dict[str, Any]:
    """
    Safely unpack a user-uploaded MJCF+STL .zip robot package into
    workspace/imported_templates/<slug>/, validate with MuJoCo, and write template.json.
    """
    raw = base64.b64decode(content_base64)
    base_name = (name or Path(filename).stem).strip() or "imported_robot"
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", base_name).strip("_").lower() or "imported_robot"

    imported_dir.mkdir(parents=True, exist_ok=True)
    target_dir = imported_dir / slug
    if target_dir.exists():
        shutil.rmtree(target_dir)
    target_dir.mkdir(parents=True, exist_ok=True)

    try:
        with zipfile.ZipFile(io.BytesIO(raw), "r") as zf:
            for member in zf.infolist():
                if member.is_dir():
                    continue
                rel = Path(member.filename)
                if rel.is_absolute() or ".." in rel.parts:
                    raise ValueError(f"Đường dẫn không hợp lệ trong file ZIP: {member.filename}")
                dest = (target_dir / rel).resolve()
                if not str(dest).startswith(str(target_dir.resolve())):
                    raise ValueError("Phát hiện đường dẫn thoát khỏi thư mục giải nén")
                dest.parent.mkdir(parents=True, exist_ok=True)
                with zf.open(member, "r") as src, open(dest, "wb") as out:
                    shutil.copyfileobj(src, out)

        entry_xml = _find_entry_xml(target_dir)
        if entry_xml is None:
            raise ValueError("File ZIP không chứa file MJCF (.xml) hoặc URDF (.urdf) nào.")

        # Validate immediately with MuJoCo & build stats
        load_generic_mjcf_template.cache_clear()
        preview = load_generic_mjcf_template(str(target_dir), slug, "imported", "DEFAULT")

        manifest = {
            "id": slug,
            "slug": slug,
            "name": base_name,
            "subtitle": f"{preview['summary']['cad_part_count']} chi tiết 3 hình chiếu • {preview['summary']['part_count']} thành phần 3D • {preview['summary']['total_mass_g']}g",
            "badge": "IMPORT ZIP",
            "origin": "imported",
            "entry_xml": str(entry_xml.relative_to(target_dir)).replace("\\", "/"),
            "default_pose": preview["pose"],
            "available_poses": preview["available_poses"],
            "source_url": source_url,
            "description": f"Bộ mẫu robot MJCF + STL nhập vào workspace/imported_templates/{slug}/ từ {filename}.",
            "stats": {
                "cadParts": preview["summary"]["cad_part_count"],
                "assemblyItems": preview["summary"]["part_count"],
                "wires": preview["summary"]["wire_count"],
            },
        }
        (target_dir / "template.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
        return {
            "template": {**manifest, "folder": f"workspace/imported_templates/{slug}"},
            "summary": preview["summary"],
        }
    except Exception:
        shutil.rmtree(target_dir, ignore_errors=True)
        raise


def _ensure_upright_mesh(
    project_root: str, template_id: str, mesh_key: str
) -> Tuple[np.ndarray, np.ndarray]:
    key = (template_id, mesh_key)
    if key in _UPRIGHT_MESH_CACHE:
        return _UPRIGHT_MESH_CACHE[key]
    if template_id in ("microduck_official", "microduck"):
        load_official_microduck(project_root, pose="STAND")
        key = ("microduck_official", mesh_key)
    else:
        for origin, sub_root in (
            ("imported", Path(project_root) / "workspace" / "imported_templates" / template_id),
            ("builtin", Path(project_root) / "library" / "templates" / template_id),
        ):
            if sub_root.is_dir():
                load_generic_mjcf_template(str(sub_root), template_id, origin, pose="DEFAULT")
                break
    if key not in _UPRIGHT_MESH_CACHE:
        raise FileNotFoundError(f"Không tìm thấy mesh STL '{mesh_key}' trong template '{template_id}'")
    return _UPRIGHT_MESH_CACHE[key]


def slice_upright_mesh_sections(
    project_root: str,
    template_id: str,
    mesh_key: str,
    offset_z_mm: float = 0.0,
    offset_y_mm: float = 0.0,
    offset_x_mm: float = 0.0,
) -> Dict[str, Any]:
    """Live slice all 3 orthogonal cross-sections (A-A @ Z, B-B @ Y, C-C @ X) on cached STL mesh."""
    verts_mm, faces = _ensure_upright_mesh(project_root, template_id, mesh_key)
    sec_aa = _slice_stl_plane_segments(verts_mm, faces, slice_axis=2, ax_u=0, ax_v=1, plane_val=offset_z_mm)
    sec_bb = _slice_stl_plane_segments(verts_mm, faces, slice_axis=1, ax_u=0, ax_v=2, plane_val=offset_y_mm)
    sec_cc = _slice_stl_plane_segments(verts_mm, faces, slice_axis=0, ax_u=1, ax_v=2, plane_val=offset_x_mm)
    return {
        "top_xy": {
            "offset_mm": round(float(offset_z_mm), 2),
            "section_segments": sec_aa,
            "section_metrics": _measure_section_metrics(sec_aa, offset_z_mm),
        },
        "front_xz": {
            "offset_mm": round(float(offset_y_mm), 2),
            "section_segments": sec_bb,
            "section_metrics": _measure_section_metrics(sec_bb, offset_y_mm),
        },
        "side_yz": {
            "offset_mm": round(float(offset_x_mm), 2),
            "section_segments": sec_cc,
            "section_metrics": _measure_section_metrics(sec_cc, offset_x_mm),
        },
    }


def export_3view_production_dxf(
    project_root: str,
    template_id: str,
    mesh_key: str,
    part_name: str,
    out_dir: Path,
    offset_z_mm: float = 0.0,
    offset_y_mm: float = 0.0,
    offset_x_mm: float = 0.0,
    drawing_code: str = "MD-01",
    tolerance_note: str = "ISO 2768-mK",
) -> Dict[str, Any]:
    """
    Generate a genuine AutoCAD 1:1 millimeter 3-view + 3-section manufacturing .DXF
    with separated layers: OUTLINE, HOLES, SECTION_CUT, CENTERLINES, DIMENSIONS, TITLEBLOCK.
    """
    import ezdxf

    verts_mm, faces = _ensure_upright_mesh(project_root, template_id, mesh_key)
    ortho = _extract_3view_and_sections(verts_mm, faces)
    live = slice_upright_mesh_sections(
        project_root, template_id, mesh_key, offset_z_mm, offset_y_mm, offset_x_mm
    )

    doc = ezdxf.new("R2010")
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()

    doc.layers.add("OUTLINE", color=7)       # white/black
    doc.layers.add("VISIBLE_EDGES", color=7)
    doc.layers.add("HIDDEN_EDGES", color=8, linetype="DASHED")
    doc.layers.add("ISO_3D", color=7)
    doc.layers.add("HOLES", color=4)         # cyan
    doc.layers.add("SECTION_CUT", color=30)  # orange
    doc.layers.add("CENTERLINES", color=1, linetype="CENTER")
    doc.layers.add("DIMENSIONS", color=3)    # green
    doc.layers.add("TITLEBLOCK", color=5)    # blue

    L, W, H = ortho["dims_mm"]
    gap = max(25.0, max(L, W, H) * 0.35)

    # ISO First-Angle 4-Quadrant Layout in 1:1 mm:
    # Front (XZ) Top-Left, Side (YZ) Top-Right, Top (XY) Bottom-Left, Isometric 3D Bottom-Right!
    pos_front = (0.0, 0.0)
    pos_side = (L * 0.5 + gap + W * 0.5, 0.0)
    pos_top = (0.0, -(H * 0.5 + gap + W * 0.5))
    pos_iso = (L * 0.5 + gap + W * 0.5, -(H * 0.5 + gap + W * 0.5))

    def draw_view(view_key: str, ox: float, oy: float, section_only: bool, label: str) -> None:
        vd = ortho["views"][view_key]
        su, sv = vd["span_mm"]
        msp.add_line((ox - su * 0.5 - 6, oy), (ox + su * 0.5 + 6, oy), dxfattribs={"layer": "CENTERLINES"})
        msp.add_line((ox, oy - sv * 0.5 - 6), (ox, oy + sv * 0.5 + 6), dxfattribs={"layer": "CENTERLINES"})

        if not section_only:
            vis = vd.get("visible_edges") or []
            hid = vd.get("hidden_edges") or []
            for s in vis:
                msp.add_line((ox + s[0], oy + s[1]), (ox + s[2], oy + s[3]), dxfattribs={"layer": "VISIBLE_EDGES"})
            for s in hid:
                msp.add_line((ox + s[0], oy + s[1]), (ox + s[2], oy + s[3]), dxfattribs={"layer": "HIDDEN_EDGES"})
            outer = vd["outer"]
            if len(outer) >= 3 and not vis:
                msp.add_lwpolyline([(ox + p[0], oy + p[1]) for p in outer], close=True, dxfattribs={"layer": "OUTLINE"})
            for h in vd["holes"]:
                if h["type"] == "circle":
                    msp.add_circle((ox + h["x"], oy + h["y"]), h["radius"], dxfattribs={"layer": "HOLES"})
                else:
                    msp.add_lwpolyline(
                        [(ox + p[0], oy + p[1]) for p in h["points"]],
                        close=True,
                        dxfattribs={"layer": "HOLES"},
                    )
            for hc in vd.get("hole_callouts", []):
                msp.add_text(
                    f"{hc['id']} D{hc['diameter_mm']:.1f}",
                    height=2.2,
                    dxfattribs={"layer": "DIMENSIONS", "insert": (ox + hc["u_mm"] + 2.0, oy + hc["v_mm"] + 2.0)},
                )
            for pt in vd.get("hole_pitches", []):
                p1x, p1y = ox + pt["p1"][0], oy + pt["p1"][1]
                p2x, p2y = ox + pt["p2"][0], oy + pt["p2"][1]
                msp.add_line((p1x, p1y), (p2x, p2y), dxfattribs={"layer": "DIMENSIONS"})
                msp.add_text(
                    f"{pt['dist_mm']:.1f}",
                    height=2.0,
                    dxfattribs={"layer": "DIMENSIONS", "insert": ((p1x + p2x) * 0.5, (p1y + p2y) * 0.5 + 1.5)},
                )
        else:
            segs = live[view_key]["section_segments"]
            for s in segs:
                msp.add_line((ox + s[0], oy + s[1]), (ox + s[2], oy + s[3]), dxfattribs={"layer": "SECTION_CUT"})

        msp.add_line((ox - su * 0.5, oy - sv * 0.5 - 6), (ox + su * 0.5, oy - sv * 0.5 - 6), dxfattribs={"layer": "DIMENSIONS"})
        msp.add_text(
            f"{vd['axes'][0]}={su:.2f} mm",
            height=2.6,
            dxfattribs={"layer": "DIMENSIONS", "insert": (ox - 10, oy - sv * 0.5 - 10)},
        )
        msp.add_line((ox - su * 0.5 - 6, oy - sv * 0.5), (ox - su * 0.5 - 6, oy + sv * 0.5), dxfattribs={"layer": "DIMENSIONS"})
        msp.add_text(
            f"{vd['axes'][1]}={sv:.2f} mm",
            height=2.6,
            dxfattribs={"layer": "DIMENSIONS", "insert": (ox - su * 0.5 - 24, oy)},
        )
        msp.add_text(
            label,
            height=3.2,
            dxfattribs={"layer": "TITLEBLOCK", "insert": (ox - su * 0.5, oy + sv * 0.5 + 6)},
        )

    draw_view("front_xz", *pos_front, False, f"FRONT VIEW (XZ) - {part_name}")
    draw_view("side_yz", *pos_side, False, "SIDE VIEW (YZ)")
    draw_view("top_xy", *pos_top, False, "TOP VIEW (XY)")

    # 4th Quadrant: Isometric 3D View in DXF
    iso = ortho.get("iso_3d") or {}
    iox, ioy = pos_iso
    for s in iso.get("visible_edges", []):
        msp.add_line((iox + s[0], ioy + s[1]), (iox + s[2], ioy + s[3]), dxfattribs={"layer": "ISO_3D"})
    for s in iso.get("hidden_edges", []):
        msp.add_line((iox + s[0], ioy + s[1]), (iox + s[2], ioy + s[3]), dxfattribs={"layer": "HIDDEN_EDGES"})
    msp.add_text(
        "ISOMETRIC 3D VIEW",
        height=3.2,
        dxfattribs={"layer": "TITLEBLOCK", "insert": (iox - max(L, W) * 0.4, ioy + max(W, H) * 0.5 + 6)},
    )

    sec_y = pos_top[1] - W * 0.5 - gap - max(W, H) * 0.5
    draw_view("top_xy", 0.0, sec_y, True, f"SECTION A-A (Z={offset_z_mm:+.1f}mm)")
    draw_view("front_xz", L + gap, sec_y, True, f"SECTION B-B (Y={offset_y_mm:+.1f}mm)")
    draw_view("side_yz", (L + gap) * 2.0, sec_y, True, f"SECTION C-C (X={offset_x_mm:+.1f}mm)")

    # Title note block
    msp.add_text(
        f"ROBOCAD STUDIO | {drawing_code} | {part_name} | {L:.2f}x{W:.2f}x{H:.2f} mm | {tolerance_note}",
        height=3.5,
        dxfattribs={"layer": "TITLEBLOCK", "insert": (-L * 0.5, sec_y - max(W, H) * 0.5 - 18)},
    )

    out_dir.mkdir(parents=True, exist_ok=True)
    safe = re.sub(r"[^a-zA-Z0-9_-]+", "_", part_name).strip("_") or mesh_key
    out_path = out_dir / f"{safe}_3view_sections.dxf"
    doc.saveas(str(out_path))
    dxf_text = out_path.read_text(encoding="utf-8", errors="replace")
    return {
        "filename": out_path.name,
        "path": str(out_path),
        "size_bytes": out_path.stat().st_size,
        "dxf_content": dxf_text,
    }


def export_3view_production_dxf_from_mesh(
    vertices: list[float],
    indices: list[int],
    part_name: str,
    out_dir: Path,
    drawing_code: str = "RC-01",
    tolerance_note: str = "ISO 2768-mK",
    manual_annotations: list[Dict[str, Any]] | None = None,
) -> Dict[str, Any]:
    """Generate a 1:1 mm 4-quadrant ISO First-Angle AutoCAD DXF directly from any Tab 2 3D B-Rep mesh."""
    import ezdxf

    verts_mm = np.asarray(vertices, dtype=np.float64).reshape(-1, 3)
    faces = np.asarray(indices, dtype=np.int32).reshape(-1, 3)
    ortho = _extract_3view_and_sections(verts_mm, faces)

    doc = ezdxf.new("R2010")
    doc.units = ezdxf.units.MM
    msp = doc.modelspace()

    doc.layers.add("OUTLINE", color=7)
    doc.layers.add("VISIBLE_EDGES", color=7)
    doc.layers.add("HIDDEN_EDGES", color=8, linetype="DASHED")
    doc.layers.add("ISO_3D", color=7)
    doc.layers.add("HOLES", color=4)
    doc.layers.add("CENTERLINES", color=1, linetype="CENTER")
    doc.layers.add("DIMENSIONS", color=3)
    doc.layers.add("MANUAL_DIM", color=4)
    doc.layers.add("GDT_CALLOUT", color=2)
    doc.layers.add("TITLEBLOCK", color=5)

    L, W, H = ortho["dims_mm"]
    gap = max(25.0, max(L, W, H) * 0.35)
    pos_front = (0.0, 0.0)
    pos_side = (L * 0.5 + gap + W * 0.5, 0.0)
    pos_top = (0.0, -(H * 0.5 + gap + W * 0.5))
    pos_iso = (L * 0.5 + gap + W * 0.5, -(H * 0.5 + gap + W * 0.5))

    def _draw_view(view_key: str, ox: float, oy: float, label: str) -> None:
        vd = ortho["views"][view_key]
        su, sv = vd["span_mm"]
        msp.add_line((ox - su * 0.5 - 6, oy), (ox + su * 0.5 + 6, oy), dxfattribs={"layer": "CENTERLINES"})
        msp.add_line((ox, oy - sv * 0.5 - 6), (ox, oy + sv * 0.5 + 6), dxfattribs={"layer": "CENTERLINES"})
        vis = vd.get("visible_edges") or []
        hid = vd.get("hidden_edges") or []
        for s in vis:
            msp.add_line((ox + s[0], oy + s[1]), (ox + s[2], oy + s[3]), dxfattribs={"layer": "VISIBLE_EDGES"})
        for s in hid:
            msp.add_line((ox + s[0], oy + s[1]), (ox + s[2], oy + s[3]), dxfattribs={"layer": "HIDDEN_EDGES"})
        outer = vd["outer"]
        if len(outer) >= 3 and not vis:
            msp.add_lwpolyline([(ox + p[0], oy + p[1]) for p in outer], close=True, dxfattribs={"layer": "OUTLINE"})
        for h in vd["holes"]:
            if h["type"] == "circle":
                msp.add_circle((ox + h["x"], oy + h["y"]), h["radius"], dxfattribs={"layer": "HOLES"})
            else:
                msp.add_lwpolyline(
                    [(ox + p[0], oy + p[1]) for p in h["points"]],
                    close=True,
                    dxfattribs={"layer": "HOLES"},
                )
        msp.add_line((ox - su * 0.5, oy - sv * 0.5 - 6), (ox + su * 0.5, oy - sv * 0.5 - 6), dxfattribs={"layer": "DIMENSIONS"})
        msp.add_text(
            f"{vd['axes'][0]}={su:.2f} mm",
            height=2.6,
            dxfattribs={"layer": "DIMENSIONS", "insert": (ox - 10, oy - sv * 0.5 - 10)},
        )
        msp.add_line((ox - su * 0.5 - 6, oy - sv * 0.5), (ox - su * 0.5 - 6, oy + sv * 0.5), dxfattribs={"layer": "DIMENSIONS"})
        msp.add_text(
            f"{vd['axes'][1]}={sv:.2f} mm",
            height=2.6,
            dxfattribs={"layer": "DIMENSIONS", "insert": (ox - su * 0.5 - 24, oy)},
        )
        msp.add_text(
            label,
            height=3.2,
            dxfattribs={"layer": "TITLEBLOCK", "insert": (ox - su * 0.5, oy + sv * 0.5 + 6)},
        )

    _draw_view("front_xz", *pos_front, f"FRONT VIEW (XZ) - {part_name}")
    _draw_view("side_yz", *pos_side, "SIDE VIEW (YZ)")
    _draw_view("top_xy", *pos_top, "TOP VIEW (XY)")

    # Write Paperspace Manual Linear Dimensions & ISO 1101 GD&T Callouts
    view_origins = {
        "front_xz": pos_front,
        "side_yz": pos_side,
        "top_xy": pos_top,
    }
    for ann in (manual_annotations or []):
        vk = str(ann.get("viewKey", "front_xz"))
        ox, oy = view_origins.get(vk, pos_front)
        kind = str(ann.get("kind", "dim_linear"))
        if kind == "dim_linear":
            p1 = ann.get("p1") or [0.0, 0.0]
            p2 = ann.get("p2") or [0.0, 0.0]
            x1, y1 = ox + float(p1[0]), oy + float(p1[1])
            x2, y2 = ox + float(p2[0]), oy + float(p2[1])
            dist = math.hypot(x2 - x1, y2 - y1)
            tol_txt = str(ann.get("label", "")).strip()
            dim_text = f"{dist:.2f} mm {tol_txt}".strip()
            nx, ny = (-(y2 - y1) / max(1e-6, dist), (x2 - x1) / max(1e-6, dist))
            off = 6.0
            dx1, dy1 = x1 + nx * off, y1 + ny * off
            dx2, dy2 = x2 + nx * off, y2 + ny * off
            msp.add_line((x1, y1), (dx1, dy1), dxfattribs={"layer": "MANUAL_DIM"})
            msp.add_line((x2, y2), (dx2, dy2), dxfattribs={"layer": "MANUAL_DIM"})
            msp.add_line((dx1, dy1), (dx2, dy2), dxfattribs={"layer": "MANUAL_DIM"})
            msp.add_text(
                dim_text,
                height=2.4,
                dxfattribs={"layer": "MANUAL_DIM", "insert": ((dx1 + dx2) * 0.5, (dy1 + dy2) * 0.5 + 1.2)},
            )
        elif kind == "gdt_callout":
            p1 = ann.get("p1") or [0.0, 0.0]
            x1, y1 = ox + float(p1[0]), oy + float(p1[1])
            lx, ly = x1 + 14.0, y1 + 12.0
            text_val = str(ann.get("label", "[perp|0.05|A]")).strip()
            msp.add_line((x1, y1), (lx, ly), dxfattribs={"layer": "GDT_CALLOUT"})
            msp.add_line((lx, ly), (lx + 24.0, ly), dxfattribs={"layer": "GDT_CALLOUT"})
            msp.add_text(
                text_val,
                height=2.3,
                dxfattribs={"layer": "GDT_CALLOUT", "insert": (lx + 1.0, ly + 1.2)},
            )

    iso = ortho.get("iso_3d") or {}
    iox, ioy = pos_iso
    for s in iso.get("visible_edges", []):
        msp.add_line((iox + s[0], ioy + s[1]), (iox + s[2], ioy + s[3]), dxfattribs={"layer": "ISO_3D"})
    for s in iso.get("hidden_edges", []):
        msp.add_line((iox + s[0], ioy + s[1]), (iox + s[2], ioy + s[3]), dxfattribs={"layer": "HIDDEN_EDGES"})
    msp.add_text(
        "ISOMETRIC 3D VIEW",
        height=3.2,
        dxfattribs={"layer": "TITLEBLOCK", "insert": (iox - max(L, W) * 0.4, ioy + max(W, H) * 0.5 + 6)},
    )
    msp.add_text(
        f"ROBOCAD STUDIO | {drawing_code} | {part_name} | {L:.2f}x{W:.2f}x{H:.2f} mm | {tolerance_note}",
        height=3.5,
        dxfattribs={"layer": "TITLEBLOCK", "insert": (-L * 0.5, pos_top[1] - max(W, H) * 0.5 - 20)},
    )

    out_dir.mkdir(parents=True, exist_ok=True)
    safe = re.sub(r"[^a-zA-Z0-9_-]+", "_", part_name).strip("_") or "robocad_part"
    out_path = out_dir / f"{safe}_3view_3D.dxf"
    doc.saveas(str(out_path))
    dxf_text = out_path.read_text(encoding="utf-8", errors="replace")
    return {
        "status": "exported",
        "filename": out_path.name,
        "path": str(out_path),
        "size_bytes": out_path.stat().st_size,
        "dxf_content": dxf_text,
    }
