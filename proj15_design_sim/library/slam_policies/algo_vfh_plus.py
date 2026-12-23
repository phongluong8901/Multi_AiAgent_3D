"""Vector Field Histogram+ (VFH+) LiDAR Navigation Algorithm."""
import math

def compute_cmd(scan_ranges, scan_angles, pose, goal, vel, dt):
    x, y, yaw = pose
    gx, gy = goal
    dx, dy = gx - x, gy - y
    dist = math.hypot(dx, dy)
    if dist < 0.32:
        return 0.0, 0.0

    goal_rel = math.atan2(math.sin(math.atan2(dy, dx) - yaw), math.cos(math.atan2(dy, dx) - yaw))
    n_sec = 36
    sec_min = [10.0] * n_sec
    for r, a in zip(scan_ranges, scan_angles):
        ang = math.atan2(math.sin(a), math.cos(a))
        idx = int(((ang + math.pi) / (2.0 * math.pi)) * n_sec) % n_sec
        if r < sec_min[idx]:
            sec_min[idx] = r

    # Safe candidate valleys where clearance > 1.05m
    thresh = 1.05
    best_ang = goal_rel
    best_cost = 1e9
    found = False
    for i in range(n_sec):
        if sec_min[i] < thresh:
            continue
        left = sec_min[(i - 1) % n_sec]
        right = sec_min[(i + 1) % n_sec]
        left2 = sec_min[(i - 2) % n_sec]
        right2 = sec_min[(i + 2) % n_sec]
        if min(left, right, left2, right2) < 0.62:
            continue
        ang_c = ((i + 0.5) / n_sec) * (2.0 * math.pi) - math.pi
        if abs(ang_c) > 2.35:
            continue
        err = abs(math.atan2(math.sin(ang_c - goal_rel), math.cos(ang_c - goal_rel)))
        cost = err + 0.35 * max(0.0, 2.0 - sec_min[i])
        if cost < best_cost:
            best_cost = cost
            best_ang = ang_c
            found = True

    front_min = min((r for r, a in zip(scan_ranges, scan_angles) if abs(math.atan2(math.sin(a), math.cos(a))) < 0.65), default=6.0)
    if not found or front_min < 0.58:
        left_avg = sum(sec_min[n_sec // 2 :]) / max(1, n_sec // 2)
        right_avg = sum(sec_min[: n_sec // 2]) / max(1, n_sec // 2)
        return (-0.12 if front_min < 0.42 else 0.04), (1.55 if left_avg >= right_avg else -1.55)

    w = max(-1.9, min(1.9, best_ang * 2.3))
    spd_scale = max(0.18, min(1.0, (front_min - 0.50) / 1.1))
    turn_slow = max(0.22, 1.0 - abs(best_ang) / 1.8)
    v = 0.88 * spd_scale * turn_slow * min(1.0, dist / 0.7)
    return v, w
