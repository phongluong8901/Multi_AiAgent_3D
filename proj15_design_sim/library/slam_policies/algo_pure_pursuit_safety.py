"""Pure Pursuit Goal Tracker with LiDAR Emergency Stop & Detour."""
import math

def compute_cmd(scan_ranges, scan_angles, pose, goal, vel, dt):
    x, y, yaw = pose
    gx, gy = goal
    dx, dy = gx - x, gy - y
    dist = math.hypot(dx, dy)
    if dist < 0.32:
        return 0.0, 0.0

    goal_rel = math.atan2(math.sin(math.atan2(dy, dx) - yaw), math.cos(math.atan2(dy, dx) - yaw))
    front = [r for r, a in zip(scan_ranges, scan_angles) if abs(math.atan2(math.sin(a), math.cos(a))) < 0.72]
    left = [r for r, a in zip(scan_ranges, scan_angles) if 0.55 <= math.atan2(math.sin(a), math.cos(a)) < 1.85]
    right = [r for r, a in zip(scan_ranges, scan_angles) if -1.85 < math.atan2(math.sin(a), math.cos(a)) <= -0.55]

    f_min = min(front) if front else 6.0
    l_min = min(left) if left else 6.0
    r_min = min(right) if right else 6.0

    if f_min < 0.90:
        turn_dir = 1.0 if l_min >= r_min else -1.0
        v_esc = -0.10 if f_min < 0.45 else 0.16
        return v_esc, 1.65 * turn_dir

    # Pure pursuit curvature kappa = 2*sin(alpha)/L
    L = max(0.65, min(1.8, dist))
    kappa = 2.0 * math.sin(goal_rel) / L
    v = 0.86 * max(0.25, min(1.0, (f_min - 0.55) / 1.0))
    w = max(-1.9, min(1.9, v * kappa * 1.45))
    return v, w
