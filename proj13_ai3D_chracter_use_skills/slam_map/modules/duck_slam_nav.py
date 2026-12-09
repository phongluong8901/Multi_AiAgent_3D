import heapq
import unicodedata
import numpy as np
import mujoco
import cv2
from scipy.spatial import cKDTree

# ==========================================================
# CAU HINH BAN DO & CAM BIEN
# ==========================================================
RES = 0.05
ORIGIN_X, ORIGIN_Y = -4.5, -4.5
GRID_W, GRID_H = 180, 180
NUM_RAYS = 180
MAX_RANGE = 5.0
HARD_RADIUS = 3       # 15cm cam cung
INFLATE_RADIUS = 8    # 40cm doc phat mem
LIDAR_GEOMGROUP = np.array([0, 1, 0, 0, 0, 0], dtype=np.uint8)

CAM_W, CAM_H = 320, 240
FOVY_DEG = 68.0
F_LEN = (CAM_H / 2.0) / np.tan(np.deg2rad(FOVY_DEG) / 2.0)
CX, CY = CAM_W / 2.0, CAM_H / 2.0
STRIDE_3D = 4
VOXEL_SIZE = 0.08

_uu, _vv = np.meshgrid(np.arange(0, CAM_W, STRIDE_3D), np.arange(0, CAM_H, STRIDE_3D))
UU_3D, VV_3D = _uu.astype(np.float32), _vv.astype(np.float32)


def world_to_grid(x, y):
    return int(round((x - ORIGIN_X) / RES)), int(round((y - ORIGIN_Y) / RES))


def grid_to_world(gx, gy):
    return ORIGIN_X + gx * RES, ORIGIN_Y + gy * RES


def in_rect(x, y, rect):
    return rect[0] <= x <= rect[2] and rect[1] <= y <= rect[3]


# ==========================================================
# 1. CAM BIEN LIDAR LOCAL + GIA LAP ODOMETRY BI TRUOT
# ==========================================================
def scan_lidar_local(model, data, base_id, floor_z=0.0):
    """Tra ve tia LiDAR trong he toa do than robot (Local Frame)."""
    pos_gt = data.xpos[base_id].copy()
    rot_gt = data.xmat[base_id].reshape(3, 3)
    yaw_gt = float(np.arctan2(rot_gt[1, 0], rot_gt[0, 0]))

    angles = np.linspace(0, 2 * np.pi, NUM_RAYS, endpoint=False)
    origin = np.array([pos_gt[0], pos_gt[1], floor_z + 0.22], dtype=np.float64)
    geomid = np.zeros(1, dtype=np.int32)

    local_hits, local_rays = [], []
    for rel_ang in angles:
        w_ang = yaw_gt + rel_ang
        d = np.array([np.cos(w_ang), np.sin(w_ang), 0.0], dtype=np.float64)
        dist = mujoco.mj_ray(model, data, origin, d, LIDAR_GEOMGROUP, 1, base_id, geomid)
        if 0 <= dist < MAX_RANGE:
            lx, ly = dist * np.cos(rel_ang), dist * np.sin(rel_ang)
            local_hits.append([lx, ly])
            local_rays.append((lx, ly, True))
        else:
            local_rays.append((MAX_RANGE * np.cos(rel_ang), MAX_RANGE * np.sin(rel_ang), False))

    return (float(pos_gt[0]), float(pos_gt[1]), yaw_gt), np.array(local_hits, dtype=np.float32), local_rays


def local_to_world_rays(pose, local_rays, floor_z=0.0):
    x, y, yaw = pose
    c, s = np.cos(yaw), np.sin(yaw)
    out = []
    for lx, ly, is_hit in local_rays:
        out.append((np.array([x + c * lx - s * ly, y + s * lx + c * ly, floor_z + 0.22]), is_hit))
    return out


class NoisyOdometry:
    """Gia lap Leg Odometry + IMU bi truot chan va troi goc (Drift)."""
    def __init__(self, init_pose, slip_std=0.06, yaw_bias=0.010, yaw_std=0.012):
        self.prev_gt = init_pose
        self.odom_pose = list(init_pose)
        self.slip_std = slip_std
        self.yaw_bias = yaw_bias
        self.yaw_std = yaw_std

    def sync_gt(self, curr_gt):
        self.prev_gt = curr_gt

    def update(self, curr_gt):
        gx0, gy0, gyaw0 = self.prev_gt
        gx1, gy1, gyaw1 = curr_gt

        dx_w, dy_w = gx1 - gx0, gy1 - gy0
        c0, s0 = np.cos(gyaw0), np.sin(gyaw0)
        dx_loc = c0 * dx_w + s0 * dy_w
        dy_loc = -s0 * dx_w + c0 * dy_w
        dyaw = (gyaw1 - gyaw0 + np.pi) % (2 * np.pi) - np.pi
        step_dist = np.hypot(dx_loc, dy_loc)

        if step_dist > 0.002 or abs(dyaw) > 0.002:
            dx_n = dx_loc * (1.0 + np.random.normal(0.0, self.slip_std))
            dy_n = dy_loc + np.random.normal(0.0, self.slip_std * step_dist * 0.5)
            dyaw_n = dyaw + self.yaw_bias * step_dist + np.random.normal(0.0, self.yaw_std * (step_dist + 0.04))
        else:
            dx_n = dy_n = dyaw_n = 0.0

        ox, oy, oyaw = self.odom_pose
        co, so = np.cos(oyaw), np.sin(oyaw)
        self.odom_pose[0] = ox + co * dx_n - so * dy_n
        self.odom_pose[1] = oy + so * dx_n + co * dy_n
        self.odom_pose[2] = (oyaw + dyaw_n + np.pi) % (2 * np.pi) - np.pi
        self.prev_gt = curr_gt
        return (dx_n, dy_n, dyaw_n), tuple(self.odom_pose)


# ==========================================================
# 2. LOG-ODDS SLAM + ICP + LOOP CLOSURE + AMCL RELOCALIZATION
# ==========================================================
def bresenham(x0, y0, x1, y1):
    cells = []
    dx, dy = abs(x1 - x0), abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx - dy
    while True:
        cells.append((x0, y0))
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 > -dy:
            err -= dy; x0 += sx
        if e2 < dx:
            err += dx; y0 += sy
    return cells


def update_map_logodds(occ_grid, pose, world_hits):
    rx, ry = world_to_grid(pose[0], pose[1])
    for p_end, is_hit in world_hits:
        ex, ey = world_to_grid(p_end[0], p_end[1])
        line = bresenham(rx, ry, ex, ey)
        end_clear = max(0, len(line) - 2) if is_hit else len(line)
        for gx, gy in line[:end_clear]:
            if 0 <= gx < GRID_W and 0 <= gy < GRID_H:
                v = occ_grid[gy, gx] - 0.55
                occ_grid[gy, gx] = -3.0 if v < -3.0 else v
        if is_hit and 0 <= ex < GRID_W and 0 <= ey < GRID_H:
            v = occ_grid[ey, ex] + 3.0
            occ_grid[ey, ex] = 8.0 if v > 8.0 else v

    grid = np.zeros((GRID_H, GRID_W), dtype=np.uint8)
    grid[occ_grid < -0.2] = 1
    grid[occ_grid > 1.2] = 2
    return grid


def icp_scan_matching_2d(local_pts, target_pts, pred_pose, max_iter=8, max_corr_dist=0.30, gate_xy=0.16, gate_yaw=0.14):
    if len(local_pts) < 15 or len(target_pts) < 25:
        return pred_pose, 9.9

    tree = cKDTree(target_pts)
    x, y, yaw = pred_pose
    ix, iy, iyaw = pred_pose
    mean_err = 9.9

    for _ in range(max_iter):
        c, s = np.cos(yaw), np.sin(yaw)
        R = np.array([[c, -s], [s, c]], dtype=np.float32)
        src_w = local_pts @ R.T + np.array([x, y], dtype=np.float32)

        dists, indices = tree.query(src_w, distance_upper_bound=max_corr_dist)
        valid = dists < max_corr_dist
        if np.sum(valid) < 12:
            break

        mean_err = float(np.mean(dists[valid]))
        P, Q = src_w[valid], target_pts[indices[valid]]
        pm, qm = P.mean(axis=0), Q.mean(axis=0)
        U, _, Vt = np.linalg.svd((P - pm).T @ (Q - qm))
        R_d = Vt.T @ U.T
        if np.linalg.det(R_d) < 0:
            Vt[-1, :] *= -1
            R_d = Vt.T @ U.T

        dyaw = float(np.arctan2(R_d[1, 0], R_d[0, 0]))
        td = qm - (pm @ R_d.T)
        x += float(td[0]); y += float(td[1])
        yaw = (yaw + dyaw + np.pi) % (2 * np.pi) - np.pi
        if np.hypot(td[0], td[1]) < 0.002 and abs(dyaw) < 0.002:
            break

    dx_t = float(np.clip(x - ix, -gate_xy, gate_xy))
    dy_t = float(np.clip(y - iy, -gate_xy, gate_xy))
    dyaw_t = float(np.clip((yaw - iyaw + np.pi) % (2 * np.pi) - np.pi, -gate_yaw, gate_yaw))
    return (ix + dx_t, iy + dy_t, (iyaw + dyaw_t + np.pi) % (2 * np.pi) - np.pi), mean_err


class LoopClosureManager:
    """Phat hien dong vong (Loop Closure) bang Keyframe ICP de nan lai sai so tich tu."""
    def __init__(self, kf_dist=1.0, search_radius=1.4, min_gap=6):
        self.keyframes = []  # list of (pose, world_pts)
        self.kf_dist = kf_dist
        self.search_radius = search_radius
        self.min_gap = min_gap
        self.closure_count = 0

    def maybe_add_and_close(self, pose, local_pts):
        if len(local_pts) < 20:
            return pose, False

        # Kiem tra dong vong voi cac keyframe cu
        closed = False
        new_pose = pose
        if len(self.keyframes) > self.min_gap:
            for old_pose, old_wpts in self.keyframes[:-self.min_gap]:
                if np.hypot(pose[0] - old_pose[0], pose[1] - old_pose[1]) < self.search_radius:
                    cand_pose, err = icp_scan_matching_2d(
                        local_pts, old_wpts, pose, max_iter=10, max_corr_dist=0.45, gate_xy=0.35, gate_yaw=0.25
                    )
                    if err < 0.075:
                        new_pose = cand_pose
                        self.closure_count += 1
                        closed = True
                        break

        # Luu keyframe moi neu da di du xa
        if not self.keyframes or np.hypot(new_pose[0] - self.keyframes[-1][0][0], new_pose[1] - self.keyframes[-1][0][1]) >= self.kf_dist:
            c, s = np.cos(new_pose[2]), np.sin(new_pose[2])
            R = np.array([[c, -s], [s, c]], dtype=np.float32)
            wpts = local_pts @ R.T + np.array([new_pose[0], new_pose[1]], dtype=np.float32)
            self.keyframes.append((new_pose, wpts))

        return new_pose, closed


class AMCLParticleFilter:
    """Dinh vi lai toan cuc (Global Relocalization) khi robot bi nhac bong sang vi tri khac."""
    def __init__(self, n_particles=220):
        self.n_particles = n_particles
        self.particles = None

    def relocalize(self, grid, local_pts, n_rounds=3):
        free_y, free_x = np.where(grid == 1)
        if len(free_x) < 20 or len(local_pts) < 12:
            return None

        # Rai hat ngau nhien tren toan bo vung trong cua ban do
        idx = np.random.choice(len(free_x), size=self.n_particles, replace=True)
        px = ORIGIN_X + free_x[idx] * RES
        py = ORIGIN_Y + free_y[idx] * RES
        pyaw = np.random.uniform(-np.pi, np.pi, size=self.n_particles)
        particles = np.stack([px, py, pyaw], axis=-1)

        # Tao ban do khoang cach toi tuong de cham diem tia LiDAR nhanh
        occ = (grid == 2).astype(np.uint8)
        dist_field = cv2.distanceTransform((1 - occ).astype(np.uint8), cv2.DIST_L2, 3) * RES
        pts_sub = local_pts[::3]  # Lay 1/3 so tia de cham diem sieu nhanh

        best_pose = None
        for r in range(n_rounds):
            weights = np.zeros(self.n_particles, dtype=np.float64)
            for i, (x, y, yaw) in enumerate(particles):
                c, s = np.cos(yaw), np.sin(yaw)
                wx = x + c * pts_sub[:, 0] - s * pts_sub[:, 1]
                wy = y + s * pts_sub[:, 0] + c * pts_sub[:, 1]
                gx = np.round((wx - ORIGIN_X) / RES).astype(np.int32)
                gy = np.round((wy - ORIGIN_Y) / RES).astype(np.int32)
                ok = (gx >= 0) & (gx < GRID_W) & (gy >= 0) & (gy < GRID_H)
                if np.sum(ok) < 8:
                    weights[i] = 1e-6
                    continue
                d_err = dist_field[gy[ok], gx[ok]]
                weights[i] = np.exp(-float(np.mean(d_err ** 2)) / 0.04)

            weights /= (np.sum(weights) + 1e-12)
            best_idx = int(np.argmax(weights))
            best_pose = tuple(float(v) for v in particles[best_idx])

            # Resample tap trung quanh cac hat diem cao
            res_idx = np.random.choice(self.n_particles, size=self.n_particles, p=weights)
            particles = particles[res_idx].copy()
            noise_xy = 0.22 / (r + 1)
            noise_yaw = 0.35 / (r + 1)
            particles[:, 0] += np.random.normal(0, noise_xy, self.n_particles)
            particles[:, 1] += np.random.normal(0, noise_xy, self.n_particles)
            particles[:, 2] = (particles[:, 2] + np.random.normal(0, noise_yaw, self.n_particles) + np.pi) % (2 * np.pi) - np.pi

        self.particles = particles
        return best_pose


# ==========================================================
# 3. COSTMAP (KEEP-OUT + SPEED ZONES) + A* + PATH SMOOTHING
# ==========================================================
def build_office_costmap(grid, keep_out_zones=None, start_cell=None, goal_cell=None):
    lethal_raw = (grid == 2).astype(np.uint8)

    # Ap dung Keep-Out Zones thanh vung cam cung
    if keep_out_zones:
        for kz in keep_out_zones:
            x0, y0 = world_to_grid(kz["rect"][0], kz["rect"][1])
            x1, y1 = world_to_grid(kz["rect"][2], kz["rect"][3])
            lethal_raw[max(0, y0):min(GRID_H, y1 + 1), max(0, x0):min(GRID_W, x1 + 1)] = 1

    wall_seal = cv2.dilate(lethal_raw, np.ones((3, 3), np.uint8))
    dist_cells = cv2.distanceTransform((1 - lethal_raw).astype(np.uint8), cv2.DIST_L2, 5)

    costmap = np.ones_like(grid, dtype=np.float32)
    in_grad = (dist_cells > HARD_RADIUS) & (dist_cells <= INFLATE_RADIUS)
    costmap[in_grad] = 1.0 + 40.0 * np.exp(-0.55 * (dist_cells[in_grad] - HARD_RADIUS))
    costmap[dist_cells <= HARD_RADIUS] = 255.0

    if start_cell is not None:
        sx, sy = start_cell
        y0, y1 = max(0, sy - 3), min(GRID_H, sy + 4)
        x0, x1 = max(0, sx - 3), min(GRID_W, sx + 4)
        sub_seal = wall_seal[y0:y1, x0:x1] > 0
        costmap[y0:y1, x0:x1][~sub_seal] = np.minimum(costmap[y0:y1, x0:x1][~sub_seal], 120.0)

    if goal_cell is not None:
        costmap[goal_cell[1], goal_cell[0]] = 1.0
    return costmap, dist_cells


def astar_soft(costmap, start, goal):
    pq = [(0.0, start)]
    came_from = {}
    g_score = {start: 0.0}
    dirs = [(-1,0,1.0),(1,0,1.0),(0,-1,1.0),(0,1,1.0),
            (-1,-1,1.414),(1,-1,1.414),(-1,1,1.414),(1,1,1.414)]
    while pq:
        _, curr = heapq.heappop(pq)
        if curr == goal:
            path = [curr]
            while curr in came_from:
                curr = came_from[curr]
                path.append(curr)
            return path[::-1]
        for dx, dy, step_c in dirs:
            nx, ny = curr[0] + dx, curr[1] + dy
            if 0 <= nx < GRID_W and 0 <= ny < GRID_H:
                cc = costmap[ny, nx]
                if cc >= 255.0:
                    continue
                ng = g_score[curr] + step_c * cc
                if ng < g_score.get((nx, ny), 1e9):
                    g_score[(nx, ny)] = ng
                    heapq.heappush(pq, (ng + np.hypot(goal[0] - nx, goal[1] - ny), (nx, ny)))
                    came_from[(nx, ny)] = curr
    return []


def smooth_path_world(path_grid, iterations=3):
    """Lam muot duong di A* (Chaikin/Gradient Smoothing) de vit buoc deu, khong bi giat goc 90 do."""
    if not path_grid:
        return []
    pts = np.array([grid_to_world(gx, gy) for gx, gy in path_grid], dtype=np.float32)
    if len(pts) < 4:
        return pts.tolist()

    # Giam mat do diem (downsample moi 2 o) truoc khi lam muot
    pts = np.vstack([pts[0], pts[1:-1:2], pts[-1]])
    smoothed = pts.copy()
    for _ in range(iterations):
        nxt = smoothed.copy()
        nxt[1:-1] = 0.25 * smoothed[:-2] + 0.50 * smoothed[1:-1] + 0.25 * smoothed[2:]
        smoothed = nxt
    return smoothed.tolist()


# ==========================================================
# 4. DWA LOCAL PLANNER (NE NGUOI DI CHUYEN) + FRONTIER + DOCKING
# ==========================================================
class DWALocalPlanner:
    """
    Dynamic Window Approach (DWA):
    Mo phong truoc 35 quy dao ngan (1.0s), du doan vi tri nguoi di chuyen
    de tu dong lach muot thay vi dung khựng cho.
    """
    def __init__(self, predict_time=1.0, dt=0.2):
        self.predict_time = predict_time
        self.dt = dt
        self.n_steps = int(round(predict_time / dt))

    def plan(self, pose, smooth_path, costmap, person_pos=None, person_vel=(0.0, 0.0), max_vx=0.38, max_yaw=1.0):
        if not smooth_path:
            return 0.0, 0.6, None, []

        x0, y0, yaw0 = pose
        # Tim diem lookahead tren duong di da lam muot
        target = smooth_path[-1]
        for wx, wy in smooth_path:
            if np.hypot(wx - x0, wy - y0) >= 0.55:
                target = (wx, wy)
                break

        v_samples = np.linspace(0.0, max_vx, 5)
        w_samples = np.linspace(-max_yaw, max_yaw, 7)

        best_score = -1e9
        best_cmd = (0.0, 0.5)
        best_traj = []

        for v in v_samples:
            for w in w_samples:
                tx, ty, tyaw = x0, y0, yaw0
                traj = [(tx, ty)]
                min_obs_cost = 0.0
                hit_lethal = False
                min_person_d = 9.9

                for k in range(1, self.n_steps + 1):
                    tyaw += w * self.dt
                    tx += v * np.cos(tyaw) * self.dt
                    ty += v * np.sin(tyaw) * self.dt
                    traj.append((tx, ty))

                    gx, gy = world_to_grid(tx, ty)
                    if not (0 <= gx < GRID_W and 0 <= gy < GRID_H) or costmap[gy, gx] >= 255.0:
                        hit_lethal = True
                        break
                    min_obs_cost = max(min_obs_cost, float(costmap[gy, gx]))

                    # Du doan vi tri nguoi tai thoi diem k * dt
                    if person_pos is not None:
                        px_pred = person_pos[0] + person_vel[0] * (k * self.dt)
                        py_pred = person_pos[1] + person_vel[1] * (k * self.dt)
                        min_person_d = min(min_person_d, float(np.hypot(tx - px_pred, ty - py_pred)))

                if hit_lethal or min_person_d < 0.42:
                    continue

                # Cham diem quy dao: gan dich + huong ve dich + tranh tuong + ne nguoi + toc do
                dist_to_t = float(np.hypot(target[0] - tx, target[1] - ty))
                desired_yaw = np.arctan2(target[1] - ty, target[0] - tx)
                head_err = abs((desired_yaw - tyaw + np.pi) % (2 * np.pi) - np.pi)

                person_bonus = min(min_person_d, 1.2) * 1.6 if person_pos is not None else 0.0
                score = -3.2 * dist_to_t - 0.9 * head_err - 0.03 * min_obs_cost + 0.6 * v + person_bonus

                if score > best_score:
                    best_score = score
                    best_cmd = (float(v), float(w))
                    best_traj = traj

        return best_cmd[0], best_cmd[1], target, best_traj


def find_frontier_goal(grid, costmap, robot_pos):
    """Tim vung bien gioi (o trong ke o xam chua quet) gan nhat de tu kham pha van phong."""
    free = (grid == 1).astype(np.uint8)
    unk = (grid == 0).astype(np.uint8)
    unk_dil = cv2.dilate(unk, np.ones((3, 3), np.uint8))
    frontiers = (free == 1) & (unk_dil == 1) & (costmap < 40.0)
    fy, fx = np.where(frontiers)
    if len(fx) == 0:
        return None

    # Loc lay diem frontier cach robot it nhat 0.6m de tranh quay tai cho
    wxs = ORIGIN_X + fx * RES
    wys = ORIGIN_Y + fy * RES
    dists = np.hypot(wxs - robot_pos[0], wys - robot_pos[1])
    valid = dists > 0.6
    if not np.any(valid):
        return None
    best_i = int(np.argmin(dists[valid]))
    return (float(wxs[valid][best_i]), float(wys[valid][best_i]))


# ==========================================================
# 5. NATURAL LANGUAGE TASK PLANNER (DIEU HUONG NGON NGU TU NHIEN)
# ==========================================================
def _strip_accents(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")


def parse_nl_command(text, semantic_zones):
    """
    Chuyen cau lenh tu nhien tieng Viet thanh chuoi nhiem vu (waypoints + trang thai).
    Vi du: "di kiem tra ban lam viec 2 roi ra sofa ngoi cho"
           -> [("ban_lam_viec_2", [2.2, -1.0], "INSPECT"), ("sofa", [0.5, 2.8], "GOAL_SIT_WAIT")]
    """
    norm = _strip_accents(text)
    alias_map = [
        ("ban_lam_viec_1", ["ban lam viec 1", "ban 1"]),
        ("ban_lam_viec_2", ["ban lam viec 2", "ban 2"]),
        ("sofa",           ["sofa", "tiep khach", "ban tra"]),
        ("tram_sac",       ["tram sac", "ve sac", "sac pin", "dock"]),
        ("cua_ra_vao",     ["cua ra vao", "cua"]),
        ("tu_ho_so",       ["tu ho so", "tu"]),
        ("chau_cay",       ["chau cay", "cay"]),
    ]

    found_tasks = []
    for zone_key, keywords in alias_map:
        if zone_key not in semantic_zones:
            continue
        for kw in keywords:
            pos_idx = norm.find(kw)
            if pos_idx != -1:
                action = "INSPECT"
                if zone_key == "tram_sac":
                    action = "DOCK"
                elif "ngoi" in norm[pos_idx:] or "cho" in norm[pos_idx:]:
                    action = "GOAL_SIT_WAIT"
                found_tasks.append((pos_idx, zone_key, semantic_zones[zone_key]["pos"], action))
                break

    found_tasks.sort(key=lambda x: x[0])
    tasks = [(z, p, a) for _, z, p, a in found_tasks]

    if "kham pha" in norm or not tasks:
        tasks.insert(0, ("frontier_explore", None, "EXPLORE"))
    return tasks


# ==========================================================
# 6. CAMERA RGB-D DETECTION & VOXEL MAP 3D LIVE
# ==========================================================
COLOR_TARGETS = {
    "plant_green": {"ranges": [((38, 90, 60), (85, 255, 255))], "bgr": (40, 220, 40)},
    "sofa_blue":   {"ranges": [((95, 80, 60), (130, 255, 255))], "bgr": (255, 130, 40)},
    "person_org":  {"ranges": [((8, 130, 90), (24, 255, 255))], "bgr": (0, 140, 255)},
}


def detect_objects_rgbd(rgb_img, depth_map):
    bgr = cv2.cvtColor(rgb_img, cv2.COLOR_RGB2BGR)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    found = []
    for label, cfg in COLOR_TARGETS.items():
        mask = np.zeros((CAM_H, CAM_W), dtype=np.uint8)
        for lo, hi in cfg["ranges"]:
            mask |= cv2.inRange(hsv, np.array(lo), np.array(hi))
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in contours:
            if cv2.contourArea(c) < 160:
                continue
            bx, by, bw, bh = cv2.boundingRect(c)
            roi_d = depth_map[by:by + bh, bx:bx + bw]
            roi_m = mask[by:by + bh, bx:bx + bw] > 0
            dist_m = float(np.median(roi_d[roi_m])) if np.any(roi_m) else 5.0
            found.append((label, dist_m))
            cv2.rectangle(bgr, (bx, by), (bx + bw, by + bh), cfg["bgr"], 2)
            cv2.putText(bgr, f"{label} {dist_m:.2f}m", (bx, max(16, by - 5)),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.42, cfg["bgr"], 1)
    return bgr, found


def rgbd_to_world_points(rgb, depth, cam_pos, cam_mat, max_dist=3.6):
    d = depth[::STRIDE_3D, ::STRIDE_3D]
    c = rgb[::STRIDE_3D, ::STRIDE_3D]
    valid = (d > 0.25) & (d < max_dist)
    if not np.any(valid):
        return np.empty((0, 3), dtype=np.float32), np.empty((0, 3), dtype=np.uint8)
    z_d = d[valid]
    pts_cam = np.stack([(UU_3D[valid] - CX) * z_d / F_LEN, -(VV_3D[valid] - CY) * z_d / F_LEN, -z_d], axis=-1)
    return (pts_cam @ cam_mat.T + cam_pos).astype(np.float32), c[valid]


class VoxelMap3D:
    def __init__(self, voxel_size=VOXEL_SIZE):
        self.voxel_size = voxel_size
        self.seen = set()
        self.pts_chunks, self.cols_chunks = [], []
        self._dirty = False
        self._pts_cache = np.empty((0, 3), dtype=np.float32)
        self._cols_cache = np.empty((0, 3), dtype=np.uint8)

    def add(self, pts, cols):
        if len(pts) == 0:
            return
        keys = np.floor(pts / self.voxel_size).astype(np.int32)
        packed = ((keys[:, 0].astype(np.int64) + 10000) << 32) | ((keys[:, 1].astype(np.int64) + 10000) << 16) | (keys[:, 2].astype(np.int64) + 10000)
        uniq_vals, uniq_idx = np.unique(packed, return_index=True)
        new_mask = np.array([int(v) not in self.seen for v in uniq_vals], dtype=bool)
        if np.any(new_mask):
            keep = uniq_idx[new_mask]
            for v in uniq_vals[new_mask]:
                self.seen.add(int(v))
            self.pts_chunks.append(pts[keep])
            self.cols_chunks.append(cols[keep])
            self._dirty = True

    def get_arrays(self):
        if self._dirty and self.pts_chunks:
            self._pts_cache = np.concatenate(self.pts_chunks, axis=0)
            self._cols_cache = np.concatenate(self.cols_chunks, axis=0)
            self.pts_chunks, self.cols_chunks = [self._pts_cache], [self._cols_cache]
            self._dirty = False
        return self._pts_cache, self._cols_cache

    def __len__(self):
        return len(self.seen)

    def save_ply(self, filename):
        pts, cols = self.get_arrays()
        if len(pts) == 0:
            return
        with open(filename, "w") as f:
            f.write(f"ply\nformat ascii 1.0\nelement vertex {len(pts)}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n")
            for p, c in zip(pts, cols):
                f.write(f"{p[0]:.4f} {p[1]:.4f} {p[2]:.4f} {int(c[0])} {int(c[1])} {int(c[2])}\n")


def render_live_3d_map(vmap3d, traj, width=320, height=240):
    canvas = np.full((height, width, 3), 24, dtype=np.uint8)
    pts, cols = vmap3d.get_arrays()
    if len(pts) == 0:
        cv2.putText(canvas, "6. 3D Voxel Map (0 pts)", (8, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (220, 220, 220), 1)
        return canvas

    cos_a, sin_a = 0.707, 0.707
    rx = pts[:, 0] * cos_a - pts[:, 1] * sin_a
    ry = pts[:, 0] * sin_a + pts[:, 1] * cos_a
    rz = pts[:, 2]

    scale = 26.0
    px = np.round(width * 0.5 + rx * scale).astype(np.int32)
    py = np.round(height * 0.66 - (ry * 0.55 + rz * 1.15) * scale).astype(np.int32)

    order = np.argsort(-ry)
    px, py, c_ord = px[order], py[order], cols[order]
    ok = (px >= 1) & (px < width - 1) & (py >= 1) & (py < height - 1)
    bgr = c_ord[ok][:, ::-1]
    canvas[py[ok], px[ok]] = bgr
    canvas[py[ok] + 1, px[ok]] = bgr
    canvas[py[ok], px[ok] + 1] = bgr

    if len(traj) > 1:
        t_arr = np.array(traj[::2], dtype=np.float32)
        trx = t_arr[:, 0] * cos_a - t_arr[:, 1] * sin_a
        try_ = t_arr[:, 0] * sin_a + t_arr[:, 1] * cos_a
        tpx = np.round(width * 0.5 + trx * scale).astype(np.int32)
        tpy = np.round(height * 0.66 - (try_ * 0.55 + 0.18 * 1.15) * scale).astype(np.int32)
        for i in range(1, len(tpx)):
            if 0 <= tpx[i] < width and 0 <= tpy[i] < height and 0 <= tpx[i-1] < width and 0 <= tpy[i-1] < height:
                cv2.line(canvas, (tpx[i-1], tpy[i-1]), (tpx[i], tpy[i]), (0, 165, 255), 2)

    cv2.putText(canvas, f"6. 3D Map Live ({len(vmap3d)} vox)", (8, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (255, 255, 255), 1)
    return canvas
