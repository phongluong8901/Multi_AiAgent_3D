import numpy as np
import mujoco

LIDAR_GEOMGROUP = np.array([0, 1, 0, 0, 0, 0], dtype=np.uint8)


def _rpy_to_mat(roll, pitch, yaw):
    cr, sr = np.cos(roll), np.sin(roll)
    cp, sp = np.cos(pitch), np.sin(pitch)
    cy, sy = np.cos(yaw), np.sin(yaw)
    Rz = np.array([[cy, -sy, 0], [sy, cy, 0], [0, 0, 1]], dtype=np.float64)
    Ry = np.array([[cp, 0, sp], [0, 1, 0], [-sp, 0, cp]], dtype=np.float64)
    Rx = np.array([[1, 0, 0], [0, cr, -sr], [0, sr, cr]], dtype=np.float64)
    return Rz @ Ry @ Rx


class RealisticSensors:
    """
    Mo phong cam bien sat phan cung that (Sim-to-Real):
    1. IMU co nhieu + bias nhe.
    2. LiDAR 2D nghieng theo than vit + nhieu Gaussian + vung mu gan + rot tia (dropout).
    3. Camera RGB-D co nhieu do sau ty le d^2 + tinh pose bang SLAM + IMU (KHONG dung data.cam_xpos).
    """
    def __init__(
        self,
        num_rays=180,
        lidar_min=0.12,
        lidar_max=5.0,
        lidar_noise_std=0.015,
        lidar_dropout=0.03,
        depth_noise_k=0.006,
        depth_dropout=0.02,
        cam_pos_in_base=(0.14, 0.0, 0.14),
        cam_pitch_down_deg=12.0,
    ):
        self.num_rays = num_rays
        self.lidar_min = lidar_min
        self.lidar_max = lidar_max
        self.lidar_noise_std = lidar_noise_std
        self.lidar_dropout = lidar_dropout
        self.depth_noise_k = depth_noise_k
        self.depth_dropout = depth_dropout

        # Extrinsic: vi tri & goc gan camera co dinh tren than vit (khop voi XML head_cam)
        self.cam_pos_in_base = np.array(cam_pos_in_base, dtype=np.float64)
        # Chuyen tu he toa do Robot (X-tien, Y-trai, Z-len) sang he Camera OpenGL (X-phai, Y-len, -Z-nhin)
        p = np.deg2rad(cam_pitch_down_deg)
        R_robot_to_cam_base = np.array([
            [ 0.0,  0.0, -1.0],
            [-1.0,  0.0,  0.0],
            [ 0.0,  1.0,  0.0],
        ], dtype=np.float64)
        R_tilt = np.array([
            [1.0,        0.0,       0.0],
            [0.0,  np.cos(p), np.sin(p)],
            [0.0, -np.sin(p), np.cos(p)],
        ], dtype=np.float64)
        self.R_base_to_cam = R_robot_to_cam_base @ R_tilt

    def read_imu(self, data, base_id, free_dof_adr):
        """Doc IMU (Roll, Pitch, Gyro) co nhieu Gaussian nhu BNO085/BMI088."""
        rot = data.xmat[base_id].reshape(3, 3)
        roll = float(np.arctan2(rot[2, 1], rot[2, 2])) + np.random.normal(0.0, np.deg2rad(0.4))
        pitch = float(np.arcsin(np.clip(-rot[2, 0], -1.0, 1.0))) + np.random.normal(0.0, np.deg2rad(0.4))
        ang_vel = data.qvel[free_dof_adr + 3 : free_dof_adr + 6].copy() + np.random.normal(0.0, 0.02, size=3)
        return roll, pitch, ang_vel

    def scan_lidar_realistic(self, model, data, base_id):
        """
        Ban tia LiDAR theo dung mat phang than vit dang nghieng (3D tilt),
        cong nhieu khoang cach, vung mu gan va rot tia.
        """
        pos_gt = data.xpos[base_id].copy()
        rot_gt = data.xmat[base_id].reshape(3, 3)
        yaw_gt = float(np.arctan2(rot_gt[1, 0], rot_gt[0, 0]))

        # Vi tri gan LiDAR tren dinh than vit (+0.10m theo truc Z than)
        origin = pos_gt + rot_gt @ np.array([0.0, 0.0, 0.10], dtype=np.float64)
        angles = np.linspace(0, 2 * np.pi, self.num_rays, endpoint=False)
        geomid = np.zeros(1, dtype=np.int32)

        local_hits, local_rays = [], []
        for rel_ang in angles:
            # Huong tia trong he than vit -> xoay sang he the gioi (bi anh huong boi Roll/Pitch!)
            d_local = np.array([np.cos(rel_ang), np.sin(rel_ang), 0.0], dtype=np.float64)
            d_world = rot_gt @ d_local
            dist = mujoco.mj_ray(model, data, origin, d_world, LIDAR_GEOMGROUP, 1, base_id, geomid)

            # Gia lap rot tia (mat tin hieu o kinh / goc xien)
            if np.random.rand() < self.lidar_dropout:
                local_rays.append((self.lidar_max * np.cos(rel_ang), self.lidar_max * np.sin(rel_ang), False))
                continue

            if self.lidar_min <= dist < self.lidar_max:
                # Cong nhieu khoang cach Gaussian
                noisy_d = float(np.clip(dist + np.random.normal(0.0, self.lidar_noise_std), self.lidar_min, self.lidar_max))
                lx, ly = noisy_d * np.cos(rel_ang), noisy_d * np.sin(rel_ang)
                local_hits.append([lx, ly])
                local_rays.append((lx, ly, True))
            else:
                local_rays.append((self.lidar_max * np.cos(rel_ang), self.lidar_max * np.sin(rel_ang), False))

        return (float(pos_gt[0]), float(pos_gt[1]), yaw_gt), np.array(local_hits, dtype=np.float32), local_rays

    def add_depth_noise(self, depth_clean):
        """Them nhieu do sau stereo/ToF (sai so tang theo d^2) va lo den dropout."""
        d = depth_clean.astype(np.float32).copy()
        valid = (d > 0.20) & (d < 4.5)
        sigma = self.depth_noise_k * (d ** 2)
        d[valid] += np.random.normal(0.0, sigma[valid]).astype(np.float32)

        # Lo den ngau nhien (khong do duoc do sau)
        drop_mask = np.random.rand(*d.shape) < self.depth_dropout
        d[drop_mask] = 0.0
        return np.clip(d, 0.0, 5.0)

    def estimate_cam_pose_sim2real(self, slam_pose, imu_roll, imu_pitch, nominal_z=0.125):
        """
        Tinh toa do & goc quay Camera 100% tu SLAM + IMU + Extrinsic
        (KHONG dung data.cam_xpos / data.cam_xmat cua MuJoCo).
        """
        sx, sy, syaw = slam_pose
        R_world_to_base = _rpy_to_mat(imu_roll, imu_pitch, syaw)
        p_base = np.array([sx, sy, nominal_z], dtype=np.float64)

        cam_pos_est = p_base + R_world_to_base @ self.cam_pos_in_base
        cam_mat_est = R_world_to_base @ self.R_base_to_cam
        return cam_pos_est, cam_mat_est
