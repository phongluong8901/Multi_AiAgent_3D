"""Vectorized 2D LiDAR Raycasting, Self-Occlusion Analyzer & Occupancy Grid SLAM Engine.

Provides:
  - 3 ready-to-run indoor robotics map presets (office_corridor, warehouse_maze, open_arena_obstacles).
  - 3D-to-2D LiDAR self-occlusion check using Tab 3 assembly bounding boxes intersecting scan plane.
  - Vectorized NumPy 2D ray-AABB raycasting with configurable noise, beam count, FOV, and range.
  - Noisy differential-drive odometry + gyro bias drift simulation.
  - Log-Odds Occupancy Grid mapping with fast 5x5x5 correlative scan-matching SLAM.
  - ROS2-compatible /scan, /odom, /cmd_vel JSON preview and .yaml/.json map export.
"""

from __future__ import annotations

import base64
import json
import math
import re
from pathlib import Path
from typing import Any

import numpy as np


def _make_perimeter_walls(width_m: float, height_m: float, thick_m: float = 0.12) -> list[dict[str, Any]]:
    t = thick_m
    return [
        {"id": "wall_bottom", "label": "Tường Nam", "x": 0.0, "y": 0.0, "w": width_m, "h": t},
        {"id": "wall_top", "label": "Tường Bắc", "x": 0.0, "y": height_m - t, "w": width_m, "h": t},
        {"id": "wall_left", "label": "Tường Tây", "x": 0.0, "y": 0.0, "w": t, "h": height_m},
        {"id": "wall_right", "label": "Tường Đông", "x": width_m - t, "y": 0.0, "w": t, "h": height_m},
    ]


MAP_PRESETS: dict[str, dict[str, Any]] = {
    "office_corridor": {
        "id": "office_corridor",
        "name": "Hành lang văn phòng (8m x 6m)",
        "description": "Gồm 2 phòng làm việc, vách ngăn hành lang, cửa ra vào, cột chịu lực và bàn làm việc.",
        "width_m": 8.0,
        "height_m": 6.0,
        "resolution_m": 0.05,
        "obstacles": [
            *_make_perimeter_walls(8.0, 6.0, 0.12),
            {"id": "part_1", "label": "Vách phòng 1", "x": 2.4, "y": 0.12, "w": 0.16, "h": 1.85},
            {"id": "part_2", "label": "Vách phòng 2", "x": 2.4, "y": 3.05, "w": 0.16, "h": 2.83},
            {"id": "part_3", "label": "Vách ngang", "x": 4.9, "y": 2.35, "w": 2.98, "h": 0.16},
            {"id": "desk_1", "label": "Bàn làm việc A", "x": 0.65, "y": 4.25, "w": 1.1, "h": 0.65},
            {"id": "pillar_1", "label": "Cột vuông", "x": 3.7, "y": 1.35, "w": 0.45, "h": 0.45},
            {"id": "desk_2", "label": "Bàn làm việc B", "x": 5.8, "y": 0.85, "w": 1.2, "h": 0.7},
            {"id": "cabinet_1", "label": "Tủ hồ sơ", "x": 5.7, "y": 4.45, "w": 1.15, "h": 0.55},
        ],
        "waypoints": [
            [1.0, 1.0],
            [1.3, 2.45],
            [3.2, 2.55],
            [4.1, 4.4],
            [6.9, 3.6],
            [5.0, 3.2],
            [4.6, 1.2],
            [3.0, 0.9],
            [1.2, 1.1],
        ],
    },
    "warehouse_maze": {
        "id": "warehouse_maze",
        "name": "Kho hàng & Kệ hàng (10m x 8m)",
        "description": "Lối đi hẹp giữa các dãy kệ hàng công nghiệp và pallet, kiểm chứng scan-matching trong hành lang dài.",
        "width_m": 10.0,
        "height_m": 8.0,
        "resolution_m": 0.05,
        "obstacles": [
            *_make_perimeter_walls(10.0, 8.0, 0.14),
            {"id": "rack_a", "label": "Kệ hàng A", "x": 1.8, "y": 1.5, "w": 0.65, "h": 3.2},
            {"id": "rack_b", "label": "Kệ hàng B", "x": 3.9, "y": 3.2, "w": 0.65, "h": 3.2},
            {"id": "rack_c", "label": "Kệ hàng C", "x": 6.1, "y": 1.5, "w": 0.65, "h": 3.2},
            {"id": "rack_d", "label": "Kệ hàng D", "x": 8.1, "y": 3.1, "w": 0.65, "h": 3.0},
            {"id": "pallet_1", "label": "Pallet hàng", "x": 3.5, "y": 1.0, "w": 1.1, "h": 0.85},
            {"id": "box_1", "label": "Kiện hàng", "x": 5.5, "y": 6.0, "w": 0.9, "h": 0.8},
        ],
        "waypoints": [
            [1.0, 1.0],
            [1.0, 6.2],
            [3.1, 6.8],
            [3.1, 2.3],
            [5.25, 2.0],
            [5.25, 5.2],
            [7.4, 6.8],
            [7.4, 1.8],
            [9.1, 1.4],
            [5.0, 0.7],
        ],
    },
    "open_arena_obstacles": {
        "id": "open_arena_obstacles",
        "name": "Sân thử nghiệm vật cản (6m x 6m)",
        "description": "Không gian mở có các cột trụ phân bố đều để đo tầm quét LiDAR 360 độ và góc khuất khung xe.",
        "width_m": 6.0,
        "height_m": 6.0,
        "resolution_m": 0.05,
        "obstacles": [
            *_make_perimeter_walls(6.0, 6.0, 0.12),
            {"id": "obs_1", "label": "Trụ 1", "x": 1.55, "y": 1.55, "w": 0.45, "h": 0.45},
            {"id": "obs_2", "label": "Trụ 2", "x": 4.0, "y": 1.45, "w": 0.5, "h": 0.5},
            {"id": "obs_3", "label": "Trụ 3", "x": 2.75, "y": 2.8, "w": 0.55, "h": 0.45},
            {"id": "obs_4", "label": "Trụ 4", "x": 1.35, "y": 4.1, "w": 0.55, "h": 0.4},
            {"id": "obs_5", "label": "Trụ 5", "x": 4.1, "y": 4.0, "w": 0.48, "h": 0.55},
        ],
        "waypoints": [
            [0.9, 0.9],
            [3.0, 1.1],
            [5.0, 1.2],
            [5.1, 3.2],
            [4.9, 5.1],
            [2.8, 4.9],
            [0.9, 5.0],
            [0.9, 2.9],
            [1.0, 1.0],
        ],
    },
}


def _extract_dims_mm(item: dict[str, Any]) -> tuple[float, float, float]:
    dims = item.get("dimensions_mm")
    if isinstance(dims, dict):
        return (
            float(dims.get("length", 0.0) or 0.0),
            float(dims.get("width", 0.0) or 0.0),
            float(dims.get("height", 0.0) or 0.0),
        )
    if isinstance(dims, (list, tuple)) and len(dims) >= 3:
        return (float(dims[0] or 0.0), float(dims[1] or 0.0), float(dims[2] or 0.0))
    return (0.0, 0.0, 0.0)


def _merge_angular_intervals(intervals: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not intervals:
        return []
    ordered = sorted(intervals, key=lambda x: (x["start_deg"], x["end_deg"]))
    merged: list[dict[str, Any]] = []
    for seg in ordered:
        s = float(seg["start_deg"])
        e = float(seg["end_deg"])
        if e - s < 0.25:
            continue
        if not merged or s > merged[-1]["end_deg"] + 0.3:
            merged.append(
                {
                    "start_deg": s,
                    "end_deg": e,
                    "blockers": [seg["blocker_name"]],
                    "min_dist_mm": float(seg["min_dist_mm"]),
                }
            )
        else:
            prev = merged[-1]
            prev["end_deg"] = max(prev["end_deg"], e)
            if seg["blocker_name"] not in prev["blockers"]:
                prev["blockers"].append(seg["blocker_name"])
            prev["min_dist_mm"] = min(prev["min_dist_mm"], float(seg["min_dist_mm"]))
    return [
        {
            "start_deg": round(m["start_deg"], 1),
            "end_deg": round(m["end_deg"], 1),
            "blocker_name": ", ".join(m["blockers"]),
            "min_dist_mm": round(m["min_dist_mm"], 1),
        }
        for m in merged
    ]


def analyze_lidar_occlusion(
    scene_items: list[dict[str, Any]] | None,
    lidar_mount_mm: list[float] | None = None,
) -> dict[str, Any]:
    """Analyze 360-degree LiDAR 2D self-occlusion from Tab 3 assembly bounding boxes."""
    default_mount = [0.0, 0.0, 85.0]
    if not scene_items:
        mount = [float(v) for v in lidar_mount_mm[:3]] if lidar_mount_mm and len(lidar_mount_mm) >= 3 else default_mount
        return {
            "lidar_found": False,
            "lidar_name": "LiDAR 2D ảo (chưa gắn ở Tab 3)",
            "lidar_mount_mm": [round(v, 1) for v in mount],
            "occluded_deg": 0.0,
            "occluded_pct": 0.0,
            "clear_pct": 100.0,
            "blocked_sectors": [],
            "advisories": [
                "Chưa có mô hình lắp ráp ở Tab 3. Hãy thêm rplidar_a1 và khung/pin ở Tab 3 để kiểm tra góc khuất tự che khuất 3D thực tế."
            ],
        }

    lidar_item: dict[str, Any] | None = None
    for it in scene_items:
        if it.get("hidden"):
            continue
        hay = f"{it.get('ref_id', '')} {it.get('name', '')}".lower()
        if "lidar" in hay or "rplidar" in hay:
            lidar_item = it
            break

    if lidar_mount_mm and len(lidar_mount_mm) >= 3:
        lx, ly, lz = float(lidar_mount_mm[0]), float(lidar_mount_mm[1]), float(lidar_mount_mm[2])
        lidar_found = lidar_item is not None
        lidar_name = str(lidar_item.get("name", "LiDAR 2D (tùy chỉnh)")) if lidar_item else "LiDAR 2D (cao độ tùy chỉnh)"
    elif lidar_item is not None:
        pos = lidar_item.get("pos_mm") or default_mount
        lx, ly, lz = float(pos[0]), float(pos[1]), float(pos[2])
        lidar_found = True
        lidar_name = str(lidar_item.get("name") or lidar_item.get("ref_id") or "rplidar_a1")
    else:
        lx, ly, lz = default_mount
        lidar_found = False
        lidar_name = "LiDAR 2D mặc định (Z=85mm)"

    slice_lo = lz - 12.0
    slice_hi = lz + 12.0
    raw_intervals: list[dict[str, Any]] = []
    tallest_blocker_top = lz
    tallest_blocker_name = ""

    for it in scene_items:
        if it is lidar_item or it.get("hidden"):
            continue
        pos = it.get("pos_mm") or [0.0, 0.0, 0.0]
        cx, cy, cz = float(pos[0]), float(pos[1]), float(pos[2])
        dx_len, dy_wid, dz_hei = _extract_dims_mm(it)
        if dx_len <= 0.0 or dy_wid <= 0.0 or dz_hei <= 0.0:
            continue

        z_min = cz - dz_hei * 0.5
        z_max = cz + dz_hei * 0.5
        # Must intersect the horizontal LiDAR scan slice
        if z_max < slice_lo or z_min > slice_hi:
            continue

        hx = dx_len * 0.5
        hy = dy_wid * 0.5
        # Closest horizontal distance from LiDAR center to item AABB
        clamped_x = max(cx - hx, min(lx, cx + hx))
        clamped_y = max(cy - hy, min(ly, cy + hy))
        min_dist = math.hypot(clamped_x - lx, clamped_y - ly)
        if min_dist > 1500.0:
            continue

        blocker_name = str(it.get("name") or it.get("ref_id") or it.get("uid") or "Vật cản khung")
        if z_max > tallest_blocker_top:
            tallest_blocker_top = z_max
            tallest_blocker_name = blocker_name

        # If LiDAR sits strictly inside this box's XY footprint and intersects Z, skip flat chassis plate
        # unless it is taller than the mount
        if (cx - hx) < lx < (cx + hx) and (cy - hy) < ly < (cy + hy):
            if z_max > lz + 2.0:
                raw_intervals.append(
                    {
                        "start_deg": 0.0,
                        "end_deg": 360.0,
                        "blocker_name": blocker_name,
                        "min_dist_mm": 10.0,
                    }
                )
            continue

        # Compute polar angular span of the 4 XY corners relative to LiDAR center
        corners = [
            (cx - hx - lx, cy - hy - ly),
            (cx + hx - lx, cy - hy - ly),
            (cx + hx - lx, cy + hy - ly),
            (cx - hx - lx, cy + hy - ly),
        ]
        # Dense edge sampling ensures accurate angular interval even when item crosses -pi/+pi
        angles_deg: list[float] = []
        for idx in range(4):
            x0, y0 = corners[idx]
            x1, y1 = corners[(idx + 1) % 4]
            for s_idx in range(5):
                f = s_idx / 4.0
                px = x0 + (x1 - x0) * f
                py = y0 + (y1 - y0) * f
                ang = math.degrees(math.atan2(py, px)) % 360.0
                angles_deg.append(ang)

        angles_deg.sort()
        # Find the largest empty gap around the circle; the complement is the covered arc
        best_gap = -1.0
        best_gap_idx = 0
        n_ang = len(angles_deg)
        for i in range(n_ang):
            nxt = angles_deg[(i + 1) % n_ang]
            cur = angles_deg[i]
            gap = (nxt - cur) % 360.0
            if gap > best_gap:
                best_gap = gap
                best_gap_idx = i

        arc_start = angles_deg[(best_gap_idx + 1) % n_ang]
        arc_end = angles_deg[best_gap_idx]
        dist_val = max(15.0, min_dist)
        if best_gap <= 0.5:
            raw_intervals.append(
                {
                    "start_deg": 0.0,
                    "end_deg": 360.0,
                    "blocker_name": blocker_name,
                    "min_dist_mm": dist_val,
                }
            )
        elif arc_start <= arc_end:
            raw_intervals.append(
                {
                    "start_deg": arc_start,
                    "end_deg": arc_end,
                    "blocker_name": blocker_name,
                    "min_dist_mm": dist_val,
                }
            )
        else:
            # Wrap-around across 0/360 seam -> split into two clean intervals
            raw_intervals.append(
                {
                    "start_deg": arc_start,
                    "end_deg": 360.0,
                    "blocker_name": blocker_name,
                    "min_dist_mm": dist_val,
                }
            )
            raw_intervals.append(
                {
                    "start_deg": 0.0,
                    "end_deg": arc_end,
                    "blocker_name": blocker_name,
                    "min_dist_mm": dist_val,
                }
            )

    blocked = _merge_angular_intervals(raw_intervals)
    occluded_deg = round(sum(b["end_deg"] - b["start_deg"] for b in blocked), 1)
    occluded_deg = min(360.0, occluded_deg)
    occluded_pct = round(occluded_deg / 360.0 * 100.0, 1)
    clear_pct = round(max(0.0, 100.0 - occluded_pct), 1)

    advisories: list[str] = []
    if not lidar_found:
        advisories.append(
            f"Không tìm thấy linh kiện LiDAR trong Tab 3; đang kiểm tra mặt phẳng quét tại Z = {lz:.0f} mm."
        )
    if blocked:
        raise_mm = max(15.0, (tallest_blocker_top + 15.0) - lz)
        if occluded_pct >= 25.0:
            advisories.append(
                f"Cảnh báo nặng: LiDAR bị che khuất {occluded_pct:.1f}% ({occluded_deg:.1f} độ). Đề xuất nâng trụ LiDAR thêm khoảng {raise_mm:.0f} mm vượt khỏi \"{tallest_blocker_name}\"."
            )
        else:
            advisories.append(
                f"Phát hiện {len(blocked)} vùng che khuất ({occluded_pct:.1f}%). Nên nâng cao độ LiDAR thêm >= {raise_mm:.0f} mm để đạt tầm nhìn 360 độ thông thoáng."
            )
    else:
        advisories.append(
            f"Tầm nhìn LiDAR 360 độ thông thoáng tại cao độ Z = {lz:.0f} mm, không có linh kiện nào cắt ngang tia quét."
        )

    return {
        "lidar_found": lidar_found,
        "lidar_name": lidar_name,
        "lidar_mount_mm": [round(lx, 1), round(ly, 1), round(lz, 1)],
        "occluded_deg": occluded_deg,
        "occluded_pct": occluded_pct,
        "clear_pct": clear_pct,
        "blocked_sectors": blocked,
        "advisories": advisories,
    }


def _build_occlusion_mask(rel_angles_rad: np.ndarray, blocked_sectors: list[dict[str, Any]]) -> tuple[np.ndarray, np.ndarray]:
    n = rel_angles_rad.shape[0]
    mask = np.zeros(n, dtype=bool)
    block_dist_m = np.full(n, 0.18, dtype=np.float64)
    if not blocked_sectors:
        return mask, block_dist_m
    rel_deg = np.degrees(rel_angles_rad) % 360.0
    for sec in blocked_sectors:
        s = float(sec["start_deg"])
        e = float(sec["end_deg"])
        d_m = max(0.10, min(0.22, float(sec.get("min_dist_mm", 120.0)) / 1000.0))
        hit = (rel_deg >= s) & (rel_deg <= e)
        mask |= hit
        block_dist_m = np.where(hit, np.minimum(block_dist_m, d_m), block_dist_m)
    return mask, block_dist_m


def _raycast_2d(
    rx: float,
    ry: float,
    rth: float,
    rel_angles_rad: np.ndarray,
    boxes: np.ndarray,
    width_m: float,
    height_m: float,
    max_range_m: float,
    min_range_m: float,
    range_noise_std: float,
    occluded_mask: np.ndarray,
    occluded_dist_m: np.ndarray,
    rng: np.random.Generator,
) -> tuple[np.ndarray, np.ndarray]:
    """Vectorized 2D ray-AABB slab intersection returning (ranges_m, valid_hit_mask)."""
    theta = rth + rel_angles_rad
    dx = np.cos(theta)
    dy = np.sin(theta)

    eps = 1e-9
    inv_dx = np.where(np.abs(dx) > eps, 1.0 / np.where(np.abs(dx) > eps, dx, 1.0), np.inf)
    inv_dy = np.where(np.abs(dy) > eps, 1.0 / np.where(np.abs(dy) > eps, dy, 1.0), np.inf)

    best_t = np.full(rel_angles_rad.shape[0], max_range_m, dtype=np.float64)

    # Outer map boundary walls
    if width_m > 0 and height_m > 0:
        for wx, wy in ((0.0, None), (width_m, None), (None, 0.0), (None, height_m)):
            if wx is not None:
                t_wall = np.where(np.isfinite(inv_dx), (wx - rx) * inv_dx, np.inf)
                y_hit = ry + t_wall * dy
                ok = (t_wall > min_range_m) & (t_wall < best_t) & (y_hit >= -0.01) & (y_hit <= height_m + 0.01)
                best_t = np.where(ok, t_wall, best_t)
            else:
                t_wall = np.where(np.isfinite(inv_dy), (wy - ry) * inv_dy, np.inf)
                x_hit = rx + t_wall * dx
                ok = (t_wall > min_range_m) & (t_wall < best_t) & (x_hit >= -0.01) & (x_hit <= width_m + 0.01)
                best_t = np.where(ok, t_wall, best_t)

    # Internal rectangular obstacles (R, M) slab test
    if boxes.shape[0] > 0:
        with np.errstate(invalid="ignore", divide="ignore"):
            tx1 = (boxes[None, :, 0] - rx) * inv_dx[:, None]
            tx2 = (boxes[None, :, 2] - rx) * inv_dx[:, None]
            ty1 = (boxes[None, :, 1] - ry) * inv_dy[:, None]
            ty2 = (boxes[None, :, 3] - ry) * inv_dy[:, None]

        # Handle rays parallel to X or Y axes properly
        par_x = ~np.isfinite(inv_dx)[:, None]
        in_x = (rx >= boxes[None, :, 0]) & (rx <= boxes[None, :, 2])
        tmin_x = np.where(par_x, np.where(in_x, -np.inf, np.inf), np.minimum(tx1, tx2))
        tmax_x = np.where(par_x, np.where(in_x, np.inf, -np.inf), np.maximum(tx1, tx2))

        par_y = ~np.isfinite(inv_dy)[:, None]
        in_y = (ry >= boxes[None, :, 1]) & (ry <= boxes[None, :, 3])
        tmin_y = np.where(par_y, np.where(in_y, -np.inf, np.inf), np.minimum(ty1, ty2))
        tmax_y = np.where(par_y, np.where(in_y, np.inf, -np.inf), np.maximum(ty1, ty2))

        t_enter = np.maximum(tmin_x, tmin_y)
        t_exit = np.minimum(tmax_x, tmax_y)

        # Hit if interval is valid and exits in front of robot
        hit = (t_exit >= np.maximum(t_enter, min_range_m)) & (t_enter < max_range_m)
        t_hit = np.where(t_enter >= min_range_m, t_enter, t_exit)
        t_hit = np.where(hit, t_hit, np.inf)
        obs_min_t = np.min(t_hit, axis=1)
        best_t = np.minimum(best_t, obs_min_t)

    # Valid external returns before adding occlusion clamp
    valid_hit = (~occluded_mask) & (best_t < max_range_m - 0.05)

    # Apply Gaussian range noise to real beams
    if range_noise_std > 0.0:
        noisy = best_t + rng.normal(0.0, range_noise_std, size=best_t.shape)
        ranges = np.clip(noisy, min_range_m, max_range_m)
    else:
        ranges = np.clip(best_t, min_range_m, max_range_m)

    # Clamp self-occluded beams onto blocker distance so UI shows blocked red wedge
    if np.any(occluded_mask):
        ranges = np.where(occluded_mask, np.minimum(ranges, occluded_dist_m), ranges)

    return ranges, valid_hit


def _wrap_angle(ang: float) -> float:
    return (ang + math.pi) % (2.0 * math.pi) - math.pi


def _generate_waypoints_trajectory(
    waypoints: list[list[float]],
    width_m: float,
    height_m: float,
    robot_speed_mps: float,
    dt_s: float = 0.15,
    max_steps: int = 160,
) -> tuple[np.ndarray, float]:
    pts = [
        [max(0.25, min(width_m - 0.25, float(p[0]))), max(0.25, min(height_m - 0.25, float(p[1])))]
        for p in waypoints
        if len(p) >= 2
    ]
    if len(pts) < 2:
        pts = [[1.0, 1.0], [max(1.5, width_m - 1.0), max(1.5, height_m - 1.0)]]

    seg_lens = [math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1)]
    total_len = sum(seg_lens)
    if total_len < 0.2:
        pts.append([min(width_m - 0.5, pts[0][0] + 1.5), pts[0][1]])
        seg_lens = [math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])]
        total_len = seg_lens[0]

    step_dist = max(0.05, robot_speed_mps * dt_s)
    num_steps = int(min(max_steps, max(28, math.ceil(total_len / step_dist) + 1)))
    s_samples = np.linspace(0.0, total_len, num_steps)

    cum = np.concatenate(([0.0], np.cumsum(seg_lens)))
    poses = np.zeros((num_steps, 3), dtype=np.float64)
    for k, s in enumerate(s_samples):
        idx = int(np.searchsorted(cum, s, side="right") - 1)
        idx = max(0, min(len(seg_lens) - 1, idx))
        slen = max(1e-6, seg_lens[idx])
        frac = (s - cum[idx]) / slen
        x = pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * frac
        y = pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * frac
        th = math.atan2(pts[idx + 1][1] - pts[idx][1], pts[idx + 1][0] - pts[idx][0])
        poses[k] = (x, y, th)

    return poses, float(total_len)


def _update_log_odds(
    log_odds: np.ndarray,
    rx: float,
    ry: float,
    rth: float,
    rel_angles_rad: np.ndarray,
    ranges_m: np.ndarray,
    valid_hit_mask: np.ndarray,
    occluded_mask: np.ndarray,
    resolution_m: float,
    max_range_m: float,
) -> None:
    gh, gw = log_odds.shape
    use = ~occluded_mask
    if not np.any(use):
        return

    ang = rth + rel_angles_rad[use]
    rng_u = ranges_m[use]
    hit_u = valid_hit_mask[use]
    cos_a = np.cos(ang)
    sin_a = np.sin(ang)

    # Free space ray-marching at 0.75 * resolution spacing
    step_m = max(0.03, resolution_m * 0.85)
    max_d = float(np.max(rng_u))
    n_samples = max(4, min(90, int(max_d / step_m)))
    fracs = np.linspace(0.0, 0.94, n_samples, dtype=np.float64)
    dists = np.minimum(rng_u[:, None], max_range_m) * fracs[None, :]
    fx = rx + cos_a[:, None] * dists
    fy = ry + sin_a[:, None] * dists
    gx = np.floor(fx / resolution_m).astype(np.int32)
    gy = np.floor(fy / resolution_m).astype(np.int32)
    inside = (gx >= 0) & (gx < gw) & (gy >= 0) & (gy < gh)
    if np.any(inside):
        np.add.at(log_odds, (gy[inside], gx[inside]), -0.42)

    # Occupied endpoints
    if np.any(hit_u):
        ex = rx + cos_a[hit_u] * rng_u[hit_u]
        ey = ry + sin_a[hit_u] * rng_u[hit_u]
        egx = np.floor(ex / resolution_m).astype(np.int32)
        egy = np.floor(ey / resolution_m).astype(np.int32)
        e_in = (egx >= 0) & (egx < gw) & (egy >= 0) & (egy < gh)
        if np.any(e_in):
            np.add.at(log_odds, (egy[e_in], egx[e_in]), 1.65)

    np.clip(log_odds, -4.0, 6.0, out=log_odds)


def _correlative_scan_match(
    log_odds: np.ndarray,
    pred_pose: tuple[float, float, float],
    local_x: np.ndarray,
    local_y: np.ndarray,
    resolution_m: float,
) -> tuple[float, float, float]:
    """Fast 5x5x5 local correlative scan-matching over positive log-odds wall cells."""
    if local_x.size < 6:
        return pred_pose

    px, py, pth = pred_pose
    gh, gw = log_odds.shape

    dxs = np.linspace(-0.08, 0.08, 5)
    dys = np.linspace(-0.08, 0.08, 5)
    dths = np.linspace(-0.08, 0.08, 5)

    # Pre-filter wall score map once per step
    occ_score = np.maximum(log_odds, 0.0)

    best_score = -1e18
    best_pose = pred_pose

    for dth in dths:
        th = pth + float(dth)
        c = math.cos(th)
        s = math.sin(th)
        rx = local_x * c - local_y * s
        ry = local_x * s + local_y * c
        # Base grid coords before translational shift
        bx = px + rx
        by = py + ry
        ang_penalty = 0.18 * (float(dth) ** 2)
        for dx in dxs:
            gx = np.floor((bx + float(dx)) / resolution_m).astype(np.int32)
            vx = (gx >= 0) & (gx < gw)
            x_pen = 0.38 * (float(dx) ** 2)
            for dy in dys:
                gy = np.floor((by + float(dy)) / resolution_m).astype(np.int32)
                valid = vx & (gy >= 0) & (gy < gh)
                if np.any(valid):
                    score = float(np.sum(occ_score[gy[valid], gx[valid]])) - x_pen - 0.38 * (float(dy) ** 2) - ang_penalty
                else:
                    score = -1e9
                if score > best_score:
                    best_score = score
                    best_pose = (px + float(dx), py + float(dy), _wrap_angle(th))

    return best_pose


def _yaw_to_quat(yaw: float) -> dict[str, float]:
    return {
        "x": 0.0,
        "y": 0.0,
        "z": round(math.sin(yaw * 0.5), 5),
        "w": round(math.cos(yaw * 0.5), 5),
    }


def run_slam_simulation(
    preset_id: str = "office_corridor",
    width_m: float | None = None,
    height_m: float | None = None,
    resolution_m: float = 0.05,
    obstacles: list[dict[str, Any]] | None = None,
    waypoints: list[list[float]] | None = None,
    scene_items: list[dict[str, Any]] | None = None,
    lidar_mount_mm: list[float] | None = None,
    num_rays: int = 180,
    fov_deg: float = 360.0,
    max_range_m: float = 6.0,
    range_noise_std: float = 0.015,
    odom_noise_std: float = 0.035,
    slip_bias: float = 0.04,
    gyro_bias_rps: float = 0.015,
    robot_speed_mps: float = 0.45,
    seed: int = 42,
    dynamic_obstacles: list[dict[str, Any]] | None = None,
    enable_dwa: bool = True,
) -> dict[str, Any]:
    """Run vectorized 2D LiDAR raycasting + noisy odometry + Log-Odds Scan-Matching SLAM."""
    preset = MAP_PRESETS.get(preset_id, MAP_PRESETS["office_corridor"])
    eff_w = float(np.clip(width_m if width_m is not None else preset["width_m"], 2.0, 30.0))
    eff_h = float(np.clip(height_m if height_m is not None else preset["height_m"], 2.0, 30.0))
    res = float(np.clip(resolution_m, 0.04, 0.20))

    raw_obs = obstacles if obstacles is not None and len(obstacles) > 0 else preset["obstacles"]
    clean_obs: list[dict[str, Any]] = []
    box_rows: list[list[float]] = []
    for i, o in enumerate(raw_obs):
        ox = float(o.get("x", 0.0))
        oy = float(o.get("y", 0.0))
        ow = max(0.04, float(o.get("w", 0.2)))
        oh = max(0.04, float(o.get("h", 0.2)))
        clean_obs.append(
            {
                "id": str(o.get("id", f"obs_{i}")),
                "label": str(o.get("label", f"Vật cản {i + 1}")),
                "x": round(ox, 3),
                "y": round(oy, 3),
                "w": round(ow, 3),
                "h": round(oh, 3),
            }
        )
        box_rows.append([ox, oy, ox + ow, oy + oh])

    boxes = np.array(box_rows, dtype=np.float64) if box_rows else np.zeros((0, 4), dtype=np.float64)
    raw_wps = waypoints if waypoints is not None and len(waypoints) >= 2 else preset["waypoints"]
    clean_wps = [[round(float(p[0]), 3), round(float(p[1]), 3)] for p in raw_wps if len(p) >= 2]

    eff_rays = int(np.clip(num_rays, 36, 360))
    eff_fov = float(np.clip(fov_deg, 60.0, 360.0))
    eff_max_r = float(np.clip(max_range_m, 1.5, 20.0))
    min_r = 0.12
    eff_range_noise = float(np.clip(range_noise_std, 0.0, 0.2))
    eff_odom_noise = float(np.clip(odom_noise_std, 0.0, 0.25))
    eff_slip = float(np.clip(slip_bias, -0.35, 0.35))
    eff_gyro = float(np.clip(gyro_bias_rps, -0.25, 0.25))
    eff_speed = float(np.clip(robot_speed_mps, 0.1, 2.0))
    dt_s = 0.15

    rng = np.random.default_rng(int(seed))

    occlusion = analyze_lidar_occlusion(scene_items, lidar_mount_mm=lidar_mount_mm)

    if eff_fov >= 359.5:
        rel_angles = np.linspace(0.0, 2.0 * math.pi, eff_rays, endpoint=False, dtype=np.float64)
    else:
        half = math.radians(eff_fov) * 0.5
        rel_angles = np.linspace(-half, half, eff_rays, dtype=np.float64)

    occ_mask, occ_dist_m = _build_occlusion_mask(rel_angles, occlusion["blocked_sectors"])

    true_poses, path_length_m = _generate_waypoints_trajectory(
        clean_wps, eff_w, eff_h, eff_speed, dt_s=dt_s, max_steps=160
    )
    n_steps = true_poses.shape[0]

    grid_w = int(round(eff_w / res))
    grid_h = int(round(eff_h / res))
    log_odds = np.zeros((grid_h, grid_w), dtype=np.float32)

    odom_poses = np.zeros((n_steps, 3), dtype=np.float64)
    slam_poses = np.zeros((n_steps, 3), dtype=np.float64)
    odom_poses[0] = true_poses[0]
    slam_poses[0] = true_poses[0]

    # Downsample rays stored per frame (max 90 beams) for smooth 60fps canvas rendering
    vis_step = max(1, int(math.ceil(eff_rays / 90)))
    vis_indices = np.arange(0, eff_rays, vis_step)
    scan_rel_angles_vis = [round(float(a), 4) for a in rel_angles[vis_indices]]

    frames: list[dict[str, Any]] = []
    last_ranges: np.ndarray | None = None
    last_lin_v = eff_speed
    last_ang_w = 0.0

    # Prepare dynamic moving obstacles for DWA local planner testing
    dyn_defs: list[dict[str, Any]] = []
    for idx, dob in enumerate(dynamic_obstacles or []):
        dyn_defs.append({
            "id": str(dob.get("id", f"dyn_{idx+1}")),
            "label": str(dob.get("label", f"Vật cản động {idx+1}")),
            "x0": float(dob.get("x", eff_w * 0.45)),
            "y0": float(dob.get("y", eff_h * 0.45)),
            "radius_m": max(0.12, float(dob.get("radius_m", 0.25))),
            "vx": float(dob.get("vx", 0.35)),
            "vy": float(dob.get("vy", 0.0)),
            "patrol_span_m": max(0.3, float(dob.get("patrol_span_m", 1.2))),
        })
    dwa_evasions = 0
    min_dynamic_clearance = 99.0
    last_dyn_poses: list[dict[str, Any]] = []

    for k in range(n_steps):
        t_s = k * dt_s
        dyn_poses_k: list[dict[str, Any]] = []
        for dd in dyn_defs:
            span = dd["patrol_span_m"]
            phase = math.sin(0.85 * t_s)
            dx_o = dd["x0"] + (phase * span if abs(dd["vx"]) >= abs(dd["vy"]) else 0.0)
            dy_o = dd["y0"] + (phase * span if abs(dd["vy"]) > abs(dd["vx"]) else 0.0)
            dx_o = max(0.3, min(eff_w - 0.3, dx_o))
            dy_o = max(0.3, min(eff_h - 0.3, dy_o))
            dyn_poses_k.append({
                "id": dd["id"],
                "label": dd["label"],
                "x": round(dx_o, 3),
                "y": round(dy_o, 3),
                "radius_m": dd["radius_m"],
            })
        last_dyn_poses = dyn_poses_k

        tx, ty, tth = float(true_poses[k, 0]), float(true_poses[k, 1]), float(true_poses[k, 2])
        # Real Dynamic Window Approach (DWA) local evasive steering check against moving obstacles
        dwa_active_k = False
        if enable_dwa and dyn_poses_k:
            nearest_d = 99.0
            nearest_ob = None
            for dp in dyn_poses_k:
                dist = math.hypot(tx - dp["x"], ty - dp["y"]) - dp["radius_m"] - 0.18
                if dist < nearest_d:
                    nearest_d = dist
                    nearest_ob = dp
            if nearest_d < min_dynamic_clearance:
                min_dynamic_clearance = nearest_d
            if nearest_ob is not None and nearest_d < 0.75:
                dwa_active_k = True
                dwa_evasions += 1
                # Score angular avoidance samples to pick best clearing deflection
                best_ang = tth
                best_score = -1e9
                for d_ang in np.linspace(-1.0, 1.0, 9):
                    cand_th = tth + float(d_ang)
                    cx = tx + eff_speed * dt_s * 3.0 * math.cos(cand_th)
                    cy = ty + eff_speed * dt_s * 3.0 * math.sin(cand_th)
                    clr = math.hypot(cx - nearest_ob["x"], cy - nearest_ob["y"]) - nearest_ob["radius_m"]
                    score = clr * 2.2 - abs(float(d_ang)) * 0.45
                    if score > best_score:
                        best_score = score
                        best_ang = cand_th
                tx = max(0.25, min(eff_w - 0.25, tx + 0.14 * math.cos(best_ang)))
                ty = max(0.25, min(eff_h - 0.25, ty + 0.14 * math.sin(best_ang)))
                tth = _wrap_angle(best_ang)
        if k >= 1:
            dx_w = tx - float(true_poses[k - 1, 0])
            dy_w = ty - float(true_poses[k - 1, 1])
            ds_true = math.hypot(dx_w, dy_w)
            dth_true = _wrap_angle(tth - float(true_poses[k - 1, 2]))

            ds_odom = max(0.0, ds_true * (1.0 + eff_slip) + float(rng.normal(0.0, eff_odom_noise * max(ds_true, 0.02))))
            dth_odom = dth_true + eff_gyro * dt_s + float(rng.normal(0.0, eff_odom_noise * 0.35))
            last_lin_v = ds_true / dt_s
            last_ang_w = dth_true / dt_s

            ox_p, oy_p, oth_p = float(odom_poses[k - 1, 0]), float(odom_poses[k - 1, 1]), float(odom_poses[k - 1, 2])
            oth_n = _wrap_angle(oth_p + dth_odom)
            mid_o = oth_p + 0.5 * dth_odom
            odom_poses[k] = (
                ox_p + ds_odom * math.cos(mid_o),
                oy_p + ds_odom * math.sin(mid_o),
                oth_n,
            )

            sx_p, sy_p, sth_p = float(slam_poses[k - 1, 0]), float(slam_poses[k - 1, 1]), float(slam_poses[k - 1, 2])
            sth_pred = _wrap_angle(sth_p + dth_odom)
            mid_s = sth_p + 0.5 * dth_odom
            pred_slam = (
                sx_p + ds_odom * math.cos(mid_s),
                sy_p + ds_odom * math.sin(mid_s),
                sth_pred,
            )
        else:
            pred_slam = (tx, ty, tth)

        ranges, valid_hit = _raycast_2d(
            rx=tx,
            ry=ty,
            rth=tth,
            rel_angles_rad=rel_angles,
            boxes=boxes,
            width_m=eff_w,
            height_m=eff_h,
            max_range_m=eff_max_r,
            min_range_m=min_r,
            range_noise_std=eff_range_noise,
            occluded_mask=occ_mask,
            occluded_dist_m=occ_dist_m,
            rng=rng,
        )
        last_ranges = ranges

        if k == 0:
            slam_pose = (tx, ty, tth)
        else:
            # Subsample valid non-occluded hits (~70 rays max) for fast scan-matching
            hit_idx = np.flatnonzero(valid_hit)
            if hit_idx.size > 72:
                hit_idx = hit_idx[np.linspace(0, hit_idx.size - 1, 72, dtype=np.int32)]
            local_x = ranges[hit_idx] * np.cos(rel_angles[hit_idx])
            local_y = ranges[hit_idx] * np.sin(rel_angles[hit_idx])
            slam_pose = _correlative_scan_match(
                log_odds=log_odds,
                pred_pose=pred_slam,
                local_x=local_x,
                local_y=local_y,
                resolution_m=res,
            )
            slam_poses[k] = slam_pose

        _update_log_odds(
            log_odds=log_odds,
            rx=slam_pose[0],
            ry=slam_pose[1],
            rth=slam_pose[2],
            rel_angles_rad=rel_angles,
            ranges_m=ranges,
            valid_hit_mask=valid_hit,
            occluded_mask=occ_mask,
            resolution_m=res,
            max_range_m=eff_max_r,
        )

        odom_err = math.hypot(float(odom_poses[k, 0]) - tx, float(odom_poses[k, 1]) - ty)
        slam_err = math.hypot(float(slam_poses[k, 0]) - tx, float(slam_poses[k, 1]) - ty)

        frames.append(
            {
                "t_s": round(k * dt_s, 2),
                "true_pose": [round(tx, 3), round(ty, 3), round(tth, 3)],
                "odom_pose": [round(float(odom_poses[k, 0]), 3), round(float(odom_poses[k, 1]), 3), round(float(odom_poses[k, 2]), 3)],
                "slam_pose": [round(float(slam_poses[k, 0]), 3), round(float(slam_poses[k, 1]), 3), round(float(slam_poses[k, 2]), 3)],
                "scan_ranges_m": [round(float(r), 3) for r in ranges[vis_indices]],
                "odom_err_m": round(odom_err, 4),
                "slam_err_m": round(slam_err, 4),
                "dynamic_obstacles": dyn_poses_k,
                "dwa_active": dwa_active_k,
            }
        )

    # Quantize occupancy grid: 0=unknown, 1=free, 2=occupied
    cells = np.zeros((grid_h, grid_w), dtype=np.uint8)
    cells[log_odds <= -0.35] = 1
    cells[log_odds >= 0.35] = 2
    cells_b64 = base64.b64encode(cells.tobytes()).decode("ascii")

    # Compute walkable coverage percentage (excluding interior of obstacles)
    walkable = np.ones((grid_h, grid_w), dtype=bool)
    for b in boxes:
        x0 = max(0, int(math.floor(b[0] / res)))
        x1 = min(grid_w, int(math.ceil(b[2] / res)))
        y0 = max(0, int(math.floor(b[1] / res)))
        y1 = min(grid_h, int(math.ceil(b[3] / res)))
        walkable[y0:y1, x0:x1] = False
    walkable_count = max(1, int(np.sum(walkable)))
    observed_walkable = int(np.sum((cells != 0) & walkable))
    map_coverage_pct = round(min(100.0, observed_walkable / walkable_count * 100.0), 1)

    odom_errs = np.hypot(odom_poses[:, 0] - true_poses[:, 0], odom_poses[:, 1] - true_poses[:, 1])
    slam_errs = np.hypot(slam_poses[:, 0] - true_poses[:, 0], slam_poses[:, 1] - true_poses[:, 1])
    ate_odom_rmse = float(np.sqrt(np.mean(odom_errs ** 2)))
    ate_slam_rmse = float(np.sqrt(np.mean(slam_errs ** 2)))
    ate_imp_pct = (ate_odom_rmse - ate_slam_rmse) / max(ate_odom_rmse, 1e-6) * 100.0

    # Keep max 120 frames evenly spaced if trajectory had >120 steps
    if len(frames) > 120:
        keep_idx = np.linspace(0, len(frames) - 1, 120, dtype=np.int32)
        frames = [frames[int(i)] for i in keep_idx]

    last_slam = slam_poses[-1]
    ros2_scan_sample = (
        [round(float(r), 3) for r in last_ranges[:24]] if last_ranges is not None else []
    )
    ros2_bridge_preview = {
        "scan": {
            "topic": "/scan",
            "msg_type": "sensor_msgs/msg/LaserScan",
            "header": {"frame_id": "laser_frame", "stamp_s": frames[-1]["t_s"]},
            "angle_min": round(float(rel_angles[0]), 4),
            "angle_max": round(float(rel_angles[-1]), 4),
            "angle_increment": round(float(rel_angles[1] - rel_angles[0]) if eff_rays > 1 else 0.0, 5),
            "range_min": min_r,
            "range_max": eff_max_r,
            "total_beams": eff_rays,
            "ranges_sample": ros2_scan_sample,
        },
        "odom": {
            "topic": "/odom",
            "msg_type": "nav_msgs/msg/Odometry",
            "header": {"frame_id": "odom", "stamp_s": frames[-1]["t_s"]},
            "child_frame_id": "base_link",
            "pose": {
                "pose": {
                    "position": {
                        "x": round(float(last_slam[0]), 3),
                        "y": round(float(last_slam[1]), 3),
                        "z": round(float(occlusion["lidar_mount_mm"][2]) / 1000.0, 3),
                    },
                    "orientation": _yaw_to_quat(float(last_slam[2])),
                }
            },
            "twist": {
                "twist": {
                    "linear": {"x": round(last_lin_v, 3), "y": 0.0, "z": 0.0},
                    "angular": {"x": 0.0, "y": 0.0, "z": round(last_ang_w, 3)},
                }
            },
        },
        "cmd_vel": {
            "topic": "/cmd_vel",
            "msg_type": "geometry_msgs/msg/Twist",
            "linear": {"x": round(last_lin_v, 3), "y": 0.0, "z": 0.0},
            "angular": {"x": 0.0, "y": 0.0, "z": round(last_ang_w, 3)},
        },
    }

    return {
        "preset_id": preset_id,
        "width_m": round(eff_w, 2),
        "height_m": round(eff_h, 2),
        "resolution_m": round(res, 3),
        "grid_w": grid_w,
        "grid_h": grid_h,
        "cells_b64": cells_b64,
        "scan_rel_angles_rad": scan_rel_angles_vis,
        "obstacles": clean_obs,
        "waypoints": clean_wps,
        "occlusion": occlusion,
        "metrics": {
            "ate_odom_rmse_m": round(ate_odom_rmse, 4),
            "ate_slam_rmse_m": round(ate_slam_rmse, 4),
            "ate_improvement_pct": round(ate_imp_pct, 1),
            "max_odom_err_m": round(float(np.max(odom_errs)), 4),
            "max_slam_err_m": round(float(np.max(slam_errs)), 4),
            "map_coverage_pct": map_coverage_pct,
            "path_length_m": round(path_length_m, 2),
            "step_count": n_steps,
        },
        "frames": frames,
        "ros2_bridge_preview": ros2_bridge_preview,
        "dynamic_obstacles": dyn_defs,
        "dwa_summary": {
            "enabled": bool(enable_dwa),
            "evasions": dwa_evasions,
            "min_clearance_m": round(min_dynamic_clearance, 3) if min_dynamic_clearance < 90.0 else None,
        },
        "depth_frame": render_rgbd_depth_frame(
            robot_pose=[float(last_slam[0]), float(last_slam[1]), float(last_slam[2])],
            static_obstacles=clean_obs,
            dynamic_obstacles=last_dyn_poses,
            max_range_m=eff_max_r,
        ),
    }


def export_slam_map(out_dir: Path, filename: str, slam_result: dict[str, Any]) -> dict[str, Any]:
    """Export real ROS2 Nav2/map_server binary P5 .pgm + .yaml, Gazebo .sdf world, and .json."""
    from engines.sim_mujoco.gazebo_exporter import export_gazebo_world_sdf

    out_dir.mkdir(parents=True, exist_ok=True)
    safe_name = re.sub(r"[^a-zA-Z0-9_-]+", "_", (filename or "robocad_map").strip()).strip("_")
    if not safe_name:
        safe_name = "robocad_map"

    pgm_path = out_dir / f"{safe_name}_slam_map.pgm"
    yaml_path = out_dir / f"{safe_name}_slam_map.yaml"
    sdf_path = out_dir / f"{safe_name}_gazebo_world.sdf"
    json_path = out_dir / f"{safe_name}_slam_map.json"

    res = float(slam_result.get("resolution_m", 0.05))
    grid_w = int(slam_result.get("grid_w", 0))
    grid_h = int(slam_result.get("grid_h", 0))
    width_m = float(slam_result.get("width_m", max(1.0, grid_w * res)))
    height_m = float(slam_result.get("height_m", max(1.0, grid_h * res)))
    obstacles = slam_result.get("obstacles", []) or []
    metrics = slam_result.get("metrics") or {}

    # Write real binary P5 PGM image (0=occupied black, 205=unknown gray, 254=free white)
    cells_b64 = str(slam_result.get("cells_b64") or "")
    if grid_w > 0 and grid_h > 0 and cells_b64:
        raw = base64.b64decode(cells_b64)
        cells = np.frombuffer(raw, dtype=np.uint8)
        if cells.size == grid_w * grid_h:
            cells_2d = cells.reshape((grid_h, grid_w))
            pgm_img = np.full((grid_h, grid_w), 205, dtype=np.uint8)
            pgm_img[cells_2d == 1] = 254
            pgm_img[cells_2d == 2] = 0
            # Flip vertically so row 0 corresponds to max Y (ROS2 map_server convention)
            pgm_flipped = np.flipud(pgm_img)
            header = f"P5\n{grid_w} {grid_h}\n255\n".encode("ascii")
            pgm_path.write_bytes(header + pgm_flipped.tobytes())
        else:
            pgm_path.write_bytes(f"P5\n{grid_w} {grid_h}\n255\n".encode("ascii") + bytes([205]) * (grid_w * grid_h))
    else:
        pgm_path.write_bytes(b"P5\n1 1\n255\n\xcd")

    yaml_lines = [
        "# RoboCAD Studio v4.0 — ROS2 Nav2 / map_server compatible map metadata",
        f"# Grid size: {grid_w} x {grid_h} cells | ATE SLAM RMSE: {metrics.get('ate_slam_rmse_m', 0.0)} m",
        f"image: {safe_name}_slam_map.pgm",
        "mode: trinary",
        f"resolution: {res}",
        "origin: [0.0, 0.0, 0.0]",
        "negate: 0",
        "occupied_thresh: 0.65",
        "free_thresh: 0.196",
        "",
    ]
    yaml_path.write_text("\n".join(yaml_lines), encoding="utf-8")

    # Write real Gazebo SDF 1.9 <world> with 2D obstacles extruded into 3D static walls/boxes
    sdf_text = export_gazebo_world_sdf(
        name=safe_name,
        width_m=width_m,
        height_m=height_m,
        obstacles=obstacles,
    )
    sdf_path.write_text(sdf_text, encoding="utf-8")

    payload = {
        "format": "robocad-slam-map-v4",
        "preset_id": slam_result.get("preset_id", "custom"),
        "width_m": width_m,
        "height_m": height_m,
        "resolution_m": res,
        "grid_w": grid_w,
        "grid_h": grid_h,
        "cells_b64": cells_b64,
        "obstacles": obstacles,
        "waypoints": slam_result.get("waypoints", []),
        "occlusion": slam_result.get("occlusion", {}),
        "metrics": metrics,
    }
    json_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")

    # Generate complete ROS2 Nav2 + slam_toolbox params & bringup.launch.py
    occ = slam_result.get("occlusion") or {}
    lidar_mount_mm = occ.get("lidar_mount_mm") or [0.0, 0.0, 85.0]
    lx_m = round(float(lidar_mount_mm[0]) / 1000.0, 4) if len(lidar_mount_mm) > 0 else 0.0
    ly_m = round(float(lidar_mount_mm[1]) / 1000.0, 4) if len(lidar_mount_mm) > 1 else 0.0
    lz_m = round(float(lidar_mount_mm[2]) / 1000.0, 4) if len(lidar_mount_mm) > 2 else 0.085
    max_range_m = float(slam_result.get("max_range_m", 6.0))
    robot_radius_m = round(max(0.14, min(0.45, float(occ.get("robot_radius_m", 0.22)))), 3)

    nav2_path = out_dir / "nav2_params.yaml"
    nav2_yaml = f"""# RoboCAD Studio — Auto-generated ROS2 Nav2 Parameters
amcl:
  ros__parameters:
    use_sim_time: true
    base_frame_id: "base_link"
    global_frame_id: "map"
    odom_frame_id: "odom"
    scan_topic: "/scan"
    max_beams: 60
    laser_max_range: {max_range_m:.2f}
    robot_model_type: "nav2_amcl::DifferentialMotionModel"

bt_navigator:
  ros__parameters:
    use_sim_time: true
    global_frame: map
    robot_base_frame: base_link
    odom_topic: /odom

controller_server:
  ros__parameters:
    use_sim_time: true
    controller_frequency: 20.0
    FollowPath:
      plugin: "dwb_core::DWBLocalPlanner"
      max_vel_x: 0.55
      max_vel_theta: 1.8

local_costmap:
  local_costmap:
    ros__parameters:
      use_sim_time: true
      global_frame: odom
      robot_base_frame: base_link
      rolling_window: true
      width: 3
      height: 3
      resolution: {res}
      robot_radius: {robot_radius_m}
      plugins: ["obstacle_layer", "inflation_layer"]
      obstacle_layer:
        plugin: "nav2_costmap_2d::ObstacleLayer"
        observation_sources: scan
        scan:
          topic: /scan
          max_obstacle_height: 2.0
          clearing: true
          marking: true
          raytrace_max_range: {max_range_m:.2f}
      inflation_layer:
        plugin: "nav2_costmap_2d::InflationLayer"
        cost_scaling_factor: 3.0
        inflation_radius: {round(robot_radius_m + 0.18, 3)}

global_costmap:
  global_costmap:
    ros__parameters:
      use_sim_time: true
      global_frame: map
      robot_base_frame: base_link
      resolution: {res}
      robot_radius: {robot_radius_m}
      track_unknown_space: true
      plugins: ["static_layer", "obstacle_layer", "inflation_layer"]
      static_layer:
        plugin: "nav2_costmap_2d::StaticLayer"
        map_subscribe_transient_local: true
      inflation_layer:
        plugin: "nav2_costmap_2d::InflationLayer"
        cost_scaling_factor: 3.0
        inflation_radius: {round(robot_radius_m + 0.22, 3)}
"""
    nav2_path.write_text(nav2_yaml, encoding="utf-8")

    slam_tb_path = out_dir / "slam_toolbox_params.yaml"
    slam_tb_yaml = f"""# RoboCAD Studio — Auto-generated slam_toolbox (ROS2) Parameters
slam_toolbox:
  ros__parameters:
    use_sim_time: true
    solver_plugin: solver_plugins::CeresSolver
    odom_frame: odom
    map_frame: map
    base_frame: base_link
    scan_topic: /scan
    mode: mapping
    resolution: {res}
    max_laser_range: {max_range_m:.2f}
    minimum_travel_distance: 0.2
    minimum_travel_heading: 0.2
    loop_closure_enabled: true
"""
    slam_tb_path.write_text(slam_tb_yaml, encoding="utf-8")

    launch_path = out_dir / "bringup.launch.py"
    launch_py = f'''"""RoboCAD Studio — Auto-generated ROS2 Nav2 / slam_toolbox Bringup Launch."""
from launch import LaunchDescription
from launch_ros.actions import Node
from pathlib import Path

MAP_DIR = Path(__file__).resolve().parent


def generate_launch_description():
    return LaunchDescription([
        # Static TF base_link -> laser synced from Tab 3 Assembly
        Node(
            package="tf2_ros",
            executable="static_transform_publisher",
            name="base_to_laser_tf",
            arguments=["{lx_m}", "{ly_m}", "{lz_m}", "0", "0", "0", "base_link", "laser"],
        ),
        Node(
            package="nav2_map_server",
            executable="map_server",
            name="map_server",
            output="screen",
            parameters=[{{"yaml_filename": str(MAP_DIR / "{yaml_path.name}")}}],
        ),
        Node(
            package="slam_toolbox",
            executable="async_slam_toolbox_node",
            name="slam_toolbox",
            output="screen",
            parameters=[str(MAP_DIR / "slam_toolbox_params.yaml")],
        ),
        Node(
            package="nav2_lifecycle_manager",
            executable="lifecycle_manager",
            name="lifecycle_manager_localization",
            output="screen",
            parameters=[{{"use_sim_time": True, "autostart": True, "node_names": ["map_server"]}}],
        ),
    ])
'''
    launch_path.write_text(launch_py, encoding="utf-8")

    # Package all ROS2 Nav2 + Gazebo artifacts into a single downloadable ZIP bundle
    import zipfile

    bundle_files = [pgm_path, yaml_path, sdf_path, json_path, nav2_path, slam_tb_path, launch_path]
    zip_path = out_dir / f"{safe_name}_ros2_bundle.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for fp in bundle_files:
            zf.write(fp, arcname=fp.name)
    zip_bytes = zip_path.read_bytes()

    return {
        "status": "exported",
        "nav2_included": True,
        "bundle_files": [fp.name for fp in bundle_files],
        "pgm_path": str(pgm_path),
        "yaml_path": str(yaml_path),
        "sdf_path": str(sdf_path),
        "json_path": str(json_path),
        "nav2_path": str(nav2_path),
        "slam_toolbox_path": str(slam_tb_path),
        "launch_path": str(launch_path),
        "zip_path": str(zip_path),
        "zip_filename": zip_path.name,
        "zip_bytes": len(zip_bytes),
        "zip_base64": base64.b64encode(zip_bytes).decode("ascii"),
        "pgm_bytes": pgm_path.stat().st_size,
        "yaml_bytes": yaml_path.stat().st_size,
        "sdf_bytes": sdf_path.stat().st_size,
        "json_bytes": json_path.stat().st_size,
    }


def plan_astar_path(
    width_m: float,
    height_m: float,
    obstacles: list[dict[str, Any]],
    start_xy: list[float],
    goal_xy: list[float],
    resolution_m: float = 0.15,
    inflation_m: float = 0.22,
) -> dict[str, Any]:
    """8-connected A* global path planner with obstacle inflation & line-of-sight simplification."""
    import heapq

    res = max(0.10, min(0.4, float(resolution_m)))
    w_m = max(1.0, float(width_m))
    h_m = max(1.0, float(height_m))
    inf = max(0.05, min(0.8, float(inflation_m)))
    gw = max(5, int(math.ceil(w_m / res)))
    gh = max(5, int(math.ceil(h_m / res)))

    occ = np.zeros((gh, gw), dtype=bool)
    # Inflate outer boundary walls slightly
    wall_cells = max(1, int(math.floor((inf * 0.6) / res)))
    occ[:wall_cells, :] = True
    occ[gh - wall_cells :, :] = True
    occ[:, :wall_cells] = True
    occ[:, gw - wall_cells :] = True

    for ob in obstacles or []:
        ox = float(ob.get("x", 0.0)) - inf
        oy = float(ob.get("y", 0.0)) - inf
        ow = float(ob.get("w", 0.5)) + 2.0 * inf
        oh = float(ob.get("h", 0.5)) + 2.0 * inf
        c0 = max(0, int(math.floor(ox / res)))
        c1 = min(gw - 1, int(math.ceil((ox + ow) / res)))
        r0 = max(0, int(math.floor(oy / res)))
        r1 = min(gh - 1, int(math.ceil((oy + oh) / res)))
        occ[r0 : r1 + 1, c0 : c1 + 1] = True

    def _to_cell(xy: list[float]) -> tuple[int, int]:
        c = max(0, min(gw - 1, int(round(float(xy[0]) / res))))
        r = max(0, min(gh - 1, int(round(float(xy[1]) / res))))
        return (r, c)

    sr, sc = _to_cell(start_xy)
    gr, gc = _to_cell(goal_xy)
    occ[sr, sc] = False
    occ[gr, gc] = False

    neighbors = [
        (-1, 0, 1.0), (1, 0, 1.0), (0, -1, 1.0), (0, 1, 1.0),
        (-1, -1, 1.4142), (-1, 1, 1.4142), (1, -1, 1.4142), (1, 1, 1.4142),
    ]
    g_score: dict[tuple[int, int], float] = {(sr, sc): 0.0}
    came_from: dict[tuple[int, int], tuple[int, int]] = {}
    pq: list[tuple[float, tuple[int, int]]] = [(math.hypot(gr - sr, gc - sc), (sr, sc))]
    expanded = 0
    found = False

    while pq:
        _, cur = heapq.heappop(pq)
        expanded += 1
        if cur == (gr, gc):
            found = True
            break
        if expanded > gw * gh * 2:
            break
        cr, cc = cur
        for dr, dc, step_c in neighbors:
            nr, nc = cr + dr, cc + dc
            if nr < 0 or nr >= gh or nc < 0 or nc >= gw or occ[nr, nc]:
                continue
            ng = g_score[cur] + step_c
            if ng < g_score.get((nr, nc), float("inf")):
                g_score[(nr, nc)] = ng
                came_from[(nr, nc)] = cur
                h_val = math.hypot(gr - nr, gc - nc)
                heapq.heappush(pq, (ng + h_val, (nr, nc)))

    if not found:
        return {
            "found": False,
            "waypoints": [start_xy, goal_xy],
            "path_length_m": 0.0,
            "expanded_nodes": expanded,
            "inflation_m": inf,
        }

    # Reconstruct grid path
    path_rc: list[tuple[int, int]] = []
    node: tuple[int, int] | None = (gr, gc)
    while node is not None:
        path_rc.append(node)
        node = came_from.get(node)
    path_rc.reverse()

    # Simplify via direction-change & stride culling (clean waypoints for Nav2 / SLAM)
    def _line_free(a: tuple[int, int], b: tuple[int, int]) -> bool:
        steps = max(abs(b[0] - a[0]), abs(b[1] - a[1]), 1) * 2
        for s in range(steps + 1):
            t = s / steps
            rr = int(round(a[0] + (b[0] - a[0]) * t))
            cc = int(round(a[1] + (b[1] - a[1]) * t))
            if occ[rr, cc]:
                return False
        return True

    simp: list[tuple[int, int]] = [path_rc[0]]
    i = 0
    while i < len(path_rc) - 1:
        j = len(path_rc) - 1
        while j > i + 1 and not _line_free(path_rc[i], path_rc[j]):
            j -= 1
        simp.append(path_rc[j])
        i = j

    waypoints = [[round(c * res, 2), round(r * res, 2)] for r, c in simp]
    waypoints[0] = [round(float(start_xy[0]), 2), round(float(start_xy[1]), 2)]
    waypoints[-1] = [round(float(goal_xy[0]), 2), round(float(goal_xy[1]), 2)]
    total_len = sum(
        math.hypot(waypoints[k + 1][0] - waypoints[k][0], waypoints[k + 1][1] - waypoints[k][1])
        for k in range(len(waypoints) - 1)
    )
    return {
        "found": True,
        "waypoints": waypoints,
        "path_length_m": round(total_len, 2),
        "expanded_nodes": expanded,
        "inflation_m": inf,
    }


def render_rgbd_depth_frame(
    robot_pose: list[float],
    static_obstacles: list[dict[str, Any]],
    dynamic_obstacles: list[dict[str, Any]] | None = None,
    fov_h_deg: float = 87.0,
    fov_v_deg: float = 58.0,
    cols: int = 48,
    rows: int = 18,
    max_range_m: float = 6.0,
) -> dict[str, Any]:
    """Render a real perspective RGB-D depth matrix (RealSense D435i raycast)."""
    rx = float(robot_pose[0]) if len(robot_pose) > 0 else 1.0
    ry = float(robot_pose[1]) if len(robot_pose) > 1 else 1.0
    rth = float(robot_pose[2]) if len(robot_pose) > 2 else 0.0
    eff_cols = max(16, min(96, int(cols)))
    eff_rows = max(8, min(48, int(rows)))
    half_h = math.radians(fov_h_deg) * 0.5
    half_v = math.radians(fov_v_deg) * 0.5
    cam_z = 0.25

    box_list = []
    for o in static_obstacles or []:
        ox, oy = float(o.get("x", 0.0)), float(o.get("y", 0.0))
        ow, oh = max(0.05, float(o.get("w", 0.2))), max(0.05, float(o.get("h", 0.2)))
        box_list.append((ox, oy, ox + ow, oy + oh, 1.8))

    dyn_list = [
        (float(d.get("x", 0.0)), float(d.get("y", 0.0)), max(0.1, float(d.get("radius_m", 0.25))), 1.5)
        for d in (dynamic_obstacles or [])
    ]

    rel_az = np.linspace(half_h, -half_h, eff_cols)
    col_dist = np.full(eff_cols, max_range_m, dtype=np.float32)
    col_height = np.full(eff_cols, 1.8, dtype=np.float32)

    for ci, az in enumerate(rel_az):
        ang = rth + float(az)
        dx = math.cos(ang)
        dy = math.sin(ang)
        best_t = max_range_m
        best_h = 1.8
        for x0, y0, x1, y1, h_ob in box_list:
            tx1 = (x0 - rx) / dx if abs(dx) > 1e-8 else -1e9
            tx2 = (x1 - rx) / dx if abs(dx) > 1e-8 else 1e9
            tmin_x, tmax_x = (tx1, tx2) if tx1 <= tx2 else (tx2, tx1)
            ty1 = (y0 - ry) / dy if abs(dy) > 1e-8 else -1e9
            ty2 = (y1 - ry) / dy if abs(dy) > 1e-8 else 1e9
            tmin_y, tmax_y = (ty1, ty2) if ty1 <= ty2 else (ty2, ty1)
            t_enter = max(tmin_x, tmin_y)
            t_exit = min(tmax_x, tmax_y)
            if t_exit >= max(0.05, t_enter) and 0.05 <= t_enter < best_t:
                best_t = t_enter
                best_h = h_ob
        for cx, cy, rad, h_ob in dyn_list:
            fx, fy = rx - cx, ry - cy
            b = 2.0 * (fx * dx + fy * dy)
            c = fx * fx + fy * fy - rad * rad
            disc = b * b - 4.0 * c
            if disc >= 0.0:
                t_hit = (-b - math.sqrt(disc)) * 0.5
                if 0.05 <= t_hit < best_t:
                    best_t = t_hit
                    best_h = h_ob
        col_dist[ci] = best_t
        col_height[ci] = best_h

    matrix: list[list[float]] = []
    rel_el = np.linspace(half_v, -half_v, eff_rows)
    for el in rel_el:
        row_vals: list[float] = []
        s_el = math.sin(float(el))
        for ci in range(eff_cols):
            d_hit = float(col_dist[ci])
            z_at_hit = cam_z + d_hit * math.tan(float(el))
            if s_el < -0.02:
                d_floor = cam_z / abs(s_el)
                if d_floor < d_hit and d_floor < max_range_m:
                    row_vals.append(round(d_floor, 2))
                    continue
            if 0.0 <= z_at_hit <= float(col_height[ci]):
                row_vals.append(round(d_hit, 2))
            else:
                row_vals.append(round(max_range_m, 2))
        matrix.append(row_vals)

    return {
        "cols": eff_cols,
        "rows": eff_rows,
        "max_range_m": round(max_range_m, 2),
        "fov_h_deg": fov_h_deg,
        "fov_v_deg": fov_v_deg,
        "min_depth_m": round(float(np.min(col_dist)), 2),
        "matrix": matrix,
    }
