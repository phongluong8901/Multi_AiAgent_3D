"""Artificial Potential Field (APF) with Tangential Local-Minima Escape."""
import math

def compute_cmd(scan_ranges, scan_angles, pose, goal, vel, dt):
    x, y, yaw = pose
    gx, gy = goal
    dx, dy = gx - x, gy - y
    dist = math.hypot(dx, dy)
    if dist < 0.32:
        return 0.0, 0.0

    # Attractive vector in robot frame
    goal_rel = math.atan2(math.sin(math.atan2(dy, dx) - yaw), math.cos(math.atan2(dy, dx) - yaw))
    fx = math.cos(goal_rel) * 1.65
    fy = math.sin(goal_rel) * 1.65

    # Repulsive vector from close LiDAR returns + mild tangential swirl
    d0 = 1.25
    front_min = 6.0
    for r, a in zip(scan_ranges, scan_angles):
        ang = math.atan2(math.sin(a), math.cos(a))
        if abs(ang) < 0.45 and r < front_min:
            front_min = r
        if 0.05 < r < d0:
            mag = 0.045 * (1.0 / r - 1.0 / d0) / (r * r)
            mag = min(mag, 0.45)
            fx -= math.cos(ang) * mag
            fy -= math.sin(ang) * mag
            # Tangential component helps slide smoothly around flat walls
            fy += (0.06 if ang <= 0 else -0.06) * (d0 - r)

    steer = math.atan2(fy, fx)
    w = max(-1.9, min(1.9, steer * 1.9))
    if front_min < 0.42:
        return 0.0, 1.4 if fy >= 0 else -1.4
    v = 0.78 * max(0.15, min(1.0, (front_min - 0.32) / 1.0)) * max(0.25, math.cos(steer * 0.8))
    return max(0.0, v), w
