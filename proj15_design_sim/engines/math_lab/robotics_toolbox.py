"""General N-DOF 3D Robotics Toolbox for RoboCAD Studio (Tab 5 MathLab Upgrade).

Replaces core MATLAB Robotics System Toolbox + Embedded Coder workflows:
  - Standard Denavit-Hartenberg (DH) Rigid-Body Tree (revolute & prismatic joints)
  - Exact SE(3) Forward Kinematics & ZYX Euler pose extraction
  - Exact Geometric Jacobian, Yoshikawa manipulability & singularity detection
  - Numerical 6-DOF Damped Least Squares (DLS) Inverse Kinematics (position + optional 3D orientation)
  - Multi-waypoint Minimum-Jerk Quintic Trajectory Planner (Joint Space & Cartesian 3D Space)
  - Coupled Recursive Newton-Euler Inverse Dynamics (RNEA) with payload & gravity
  - 4-target deployable MIMO firmware codegen:
      * ESP32 / Arduino FreeRTOS C++ (.ino)
      * STM32 HAL zero-alloc C/C++ header (.h)
      * ROS2 rclpy Control Node (.py)
      * MATLAB Robotics System Toolbox (.m)
  - Real native `g++ -O2 -std=c++17` SIL verification for generated C/C++ MIMO firmware
"""

from __future__ import annotations

import math
import os
import re
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any

import numpy as np
from scipy.linalg import expm, logm

from engines.math_lab.solver import _find_gpp

# ---------- Real-World 3D Robot Presets (Standard DH Table) ----------

ROBOTICS_3D_PRESETS: dict[str, dict[str, Any]] = {
    "arm_6dof_ur_mini": {
        "id": "arm_6dof_ur_mini",
        "name": "Cánh tay công nghiệp 6-DOF (UR-Mini)",
        "category": "Manipulator 6-DOF",
        "description": "Cánh tay 6 bậc tự do chuẩn công nghiệp (tương tự UR3e): giải full pose 6D (X, Y, Z, Roll, Pitch, Yaw), quy hoạch quỹ đạo gắp-đặt và tính mô-men RNEA.",
        "solve_orientation_default": True,
        "default_space": "joint",
        "default_payload_kg": 0.45,
        "dh_links": [
            {"name": "J1_Base_Yaw", "joint_type": "revolute", "a": 0.0, "d": 0.152, "alpha_deg": 90.0, "theta_offset_deg": 0.0, "mass_kg": 0.90, "q_min_deg": -180.0, "q_max_deg": 180.0, "max_vel_rps": 3.14, "max_torque_nm": 28.0},
            {"name": "J2_Shoulder", "joint_type": "revolute", "a": -0.244, "d": 0.0, "alpha_deg": 0.0, "theta_offset_deg": 0.0, "mass_kg": 1.15, "q_min_deg": -160.0, "q_max_deg": 160.0, "max_vel_rps": 3.14, "max_torque_nm": 28.0},
            {"name": "J3_Elbow", "joint_type": "revolute", "a": -0.213, "d": 0.0, "alpha_deg": 0.0, "theta_offset_deg": 0.0, "mass_kg": 0.80, "q_min_deg": -155.0, "q_max_deg": 155.0, "max_vel_rps": 3.14, "max_torque_nm": 18.0},
            {"name": "J4_Wrist1", "joint_type": "revolute", "a": 0.0, "d": 0.112, "alpha_deg": 90.0, "theta_offset_deg": 0.0, "mass_kg": 0.45, "q_min_deg": -180.0, "q_max_deg": 180.0, "max_vel_rps": 4.2, "max_torque_nm": 9.0},
            {"name": "J5_Wrist2", "joint_type": "revolute", "a": 0.0, "d": 0.085, "alpha_deg": -90.0, "theta_offset_deg": 0.0, "mass_kg": 0.35, "q_min_deg": -180.0, "q_max_deg": 180.0, "max_vel_rps": 4.2, "max_torque_nm": 9.0},
            {"name": "J6_Wrist3", "joint_type": "revolute", "a": 0.0, "d": 0.082, "alpha_deg": 0.0, "theta_offset_deg": 0.0, "mass_kg": 0.25, "q_min_deg": -180.0, "q_max_deg": 180.0, "max_vel_rps": 5.0, "max_torque_nm": 6.0},
        ],
        "waypoints": [
            {"name": "Home", "pos_m": [0.22, -0.14, 0.36], "rpy_deg": [180.0, 0.0, 0.0], "duration_s": 0.0},
            {"name": "Pre-Pick", "pos_m": [0.30, 0.14, 0.28], "rpy_deg": [180.0, 0.0, 25.0], "duration_s": 1.3},
            {"name": "Pick", "pos_m": [0.30, 0.14, 0.13], "rpy_deg": [180.0, 0.0, 25.0], "duration_s": 1.0},
            {"name": "Place", "pos_m": [0.16, 0.28, 0.26], "rpy_deg": [180.0, 0.0, -35.0], "duration_s": 1.4},
        ],
    },
    "arm_4dof_scara": {
        "id": "arm_4dof_scara",
        "name": "Robot SCARA 4-DOF (R-R-P-R Gắp nhanh)",
        "category": "SCARA 4-DOF",
        "description": "Cánh tay SCARA công nghiệp gồm 2 khớp quay phẳng, 1 trục nâng tịnh tiến Z (prismatic) và 1 khớp xoay đầu hút.",
        "solve_orientation_default": False,
        "default_space": "cartesian",
        "default_payload_kg": 0.60,
        "dh_links": [
            {"name": "J1_Arm1", "joint_type": "revolute", "a": 0.25, "d": 0.32, "alpha_deg": 0.0, "theta_offset_deg": 0.0, "mass_kg": 1.10, "q_min_deg": -145.0, "q_max_deg": 145.0, "max_vel_rps": 5.5, "max_torque_nm": 18.0},
            {"name": "J2_Arm2", "joint_type": "revolute", "a": 0.20, "d": 0.0, "alpha_deg": 180.0, "theta_offset_deg": 0.0, "mass_kg": 0.75, "q_min_deg": -145.0, "q_max_deg": 145.0, "max_vel_rps": 6.5, "max_torque_nm": 12.0},
            {"name": "J3_Quill_Z", "joint_type": "prismatic", "a": 0.0, "d": 0.04, "alpha_deg": 0.0, "theta_offset_deg": 0.0, "mass_kg": 0.45, "q_min_deg": 0.0, "q_max_deg": 0.22, "max_vel_rps": 0.8, "max_torque_nm": 45.0},
            {"name": "J4_Tool_Yaw", "joint_type": "revolute", "a": 0.0, "d": 0.05, "alpha_deg": 0.0, "theta_offset_deg": 0.0, "mass_kg": 0.20, "q_min_deg": -180.0, "q_max_deg": 180.0, "max_vel_rps": 8.0, "max_torque_nm": 4.0},
        ],
        "waypoints": [
            {"name": "Start", "pos_m": [0.34, -0.16, 0.22], "rpy_deg": [180.0, 0.0, 0.0], "duration_s": 0.0},
            {"name": "Drop_Pick", "pos_m": [0.34, -0.16, 0.08], "rpy_deg": [180.0, 0.0, 0.0], "duration_s": 0.9},
            {"name": "Lift_Transfer", "pos_m": [0.28, 0.24, 0.22], "rpy_deg": [180.0, 0.0, 0.0], "duration_s": 1.1},
            {"name": "Place", "pos_m": [0.28, 0.24, 0.09], "rpy_deg": [180.0, 0.0, 0.0], "duration_s": 0.8},
        ],
    },
    "leg_3dof_quadruped": {
        "id": "leg_3dof_quadruped",
        "name": "Chân Robot 4 chân 3-DOF (Quadruped Swing-Stance)",
        "category": "Legged 3-DOF",
        "description": "Chân chó robot 3 bậc tự do (Hip Abduction + Thigh Pitch + Knee Pitch) mô phỏng chu kỳ bước đi 3D và tính mô-men xoắn khi chạm đất.",
        "solve_orientation_default": False,
        "default_space": "cartesian",
        "default_payload_kg": 1.20,
        "dh_links": [
            {"name": "J1_Hip_Roll", "joint_type": "revolute", "a": 0.065, "d": 0.0, "alpha_deg": 90.0, "theta_offset_deg": 0.0, "mass_kg": 0.42, "q_min_deg": -45.0, "q_max_deg": 45.0, "max_vel_rps": 10.0, "max_torque_nm": 16.0},
            {"name": "J2_Thigh", "joint_type": "revolute", "a": 0.21, "d": 0.0, "alpha_deg": 0.0, "theta_offset_deg": -45.0, "mass_kg": 0.55, "q_min_deg": -120.0, "q_max_deg": 120.0, "max_vel_rps": 12.0, "max_torque_nm": 18.0},
            {"name": "J3_Knee", "joint_type": "revolute", "a": 0.21, "d": 0.0, "alpha_deg": 0.0, "theta_offset_deg": 90.0, "mass_kg": 0.28, "q_min_deg": -140.0, "q_max_deg": 140.0, "max_vel_rps": 12.0, "max_torque_nm": 22.0},
        ],
        "waypoints": [
            {"name": "Stance_Rear", "pos_m": [0.16, -0.06, -0.22], "rpy_deg": [0.0, 0.0, 0.0], "duration_s": 0.0},
            {"name": "Swing_Lift", "pos_m": [0.18, 0.04, -0.14], "rpy_deg": [0.0, 0.0, 0.0], "duration_s": 0.65},
            {"name": "Touchdown", "pos_m": [0.19, 0.14, -0.22], "rpy_deg": [0.0, 0.0, 0.0], "duration_s": 0.65},
            {"name": "Push_Back", "pos_m": [0.16, -0.06, -0.22], "rpy_deg": [0.0, 0.0, 0.0], "duration_s": 0.90},
        ],
    },
    "leg_5dof_biped": {
        "id": "leg_5dof_biped",
        "name": "Chân Robot 2 chân 5-DOF (Biped / MicroDuck)",
        "category": "Legged 5-DOF",
        "description": "Chuỗi động học chân robot 2 chân 5 bậc tự do (Hip Yaw, Hip Roll, Hip Pitch, Knee, Ankle) cho bước đi không gian 3D.",
        "solve_orientation_default": False,
        "default_space": "joint",
        "default_payload_kg": 0.40,
        "dh_links": [
            {"name": "J1_Hip_Yaw", "joint_type": "revolute", "a": 0.0, "d": -0.04, "alpha_deg": -90.0, "theta_offset_deg": 0.0, "mass_kg": 0.18, "q_min_deg": -60.0, "q_max_deg": 60.0, "max_vel_rps": 8.0, "max_torque_nm": 6.0},
            {"name": "J2_Hip_Roll", "joint_type": "revolute", "a": 0.0, "d": 0.0, "alpha_deg": 90.0, "theta_offset_deg": 0.0, "mass_kg": 0.16, "q_min_deg": -45.0, "q_max_deg": 45.0, "max_vel_rps": 8.0, "max_torque_nm": 6.0},
            {"name": "J3_Hip_Pitch", "joint_type": "revolute", "a": 0.16, "d": 0.0, "alpha_deg": 0.0, "theta_offset_deg": -90.0, "mass_kg": 0.30, "q_min_deg": -100.0, "q_max_deg": 100.0, "max_vel_rps": 10.0, "max_torque_nm": 10.0},
            {"name": "J4_Knee_Pitch", "joint_type": "revolute", "a": 0.16, "d": 0.0, "alpha_deg": 0.0, "theta_offset_deg": 0.0, "mass_kg": 0.22, "q_min_deg": -130.0, "q_max_deg": 130.0, "max_vel_rps": 10.0, "max_torque_nm": 12.0},
            {"name": "J5_Ankle_Pitch", "joint_type": "revolute", "a": 0.06, "d": 0.0, "alpha_deg": 0.0, "theta_offset_deg": 90.0, "mass_kg": 0.12, "q_min_deg": -70.0, "q_max_deg": 70.0, "max_vel_rps": 10.0, "max_torque_nm": 6.0},
        ],
        "waypoints": [
            {"name": "Stand", "pos_m": [0.06, 0.0, -0.32], "rpy_deg": [0.0, 0.0, 0.0], "duration_s": 0.0},
            {"name": "Lift_Step", "pos_m": [0.12, 0.03, -0.24], "rpy_deg": [0.0, 0.0, 0.0], "duration_s": 0.75},
            {"name": "Stride_Forward", "pos_m": [0.15, 0.02, -0.31], "rpy_deg": [0.0, 0.0, 0.0], "duration_s": 0.75},
            {"name": "Return", "pos_m": [0.06, 0.0, -0.32], "rpy_deg": [0.0, 0.0, 0.0], "duration_s": 0.85},
        ],
    },
}


# ---------- SE(3) Math Helpers ----------


def _rpy_deg_to_rot(rpy_deg: list[float] | tuple[float, float, float]) -> np.ndarray:
    """Convert ZYX Euler angles [roll_deg, pitch_deg, yaw_deg] to 3x3 rotation matrix."""
    r, p, y = (math.radians(float(rpy_deg[0])), math.radians(float(rpy_deg[1])), math.radians(float(rpy_deg[2])))
    cr, sr = math.cos(r), math.sin(r)
    cp, sp = math.cos(p), math.sin(p)
    cy, sy = math.cos(y), math.sin(y)
    return np.array(
        [
            [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
            [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
            [-sp, cp * sr, cp * cr],
        ],
        dtype=np.float64,
    )


def _rot_to_rpy_deg(R: np.ndarray) -> list[float]:
    """Extract ZYX Euler angles [roll_deg, pitch_deg, yaw_deg] from 3x3 rotation matrix."""
    sy = math.sqrt(float(R[0, 0] * R[0, 0] + R[1, 0] * R[1, 0]))
    singular = sy < 1e-6
    if not singular:
        roll = math.atan2(float(R[2, 1]), float(R[2, 2]))
        pitch = math.atan2(float(-R[2, 0]), sy)
        yaw = math.atan2(float(R[1, 0]), float(R[0, 0]))
    else:
        roll = math.atan2(float(-R[1, 2]), float(R[1, 1]))
        pitch = math.atan2(float(-R[2, 0]), sy)
        yaw = 0.0
    return [round(math.degrees(roll), 2), round(math.degrees(pitch), 2), round(math.degrees(yaw), 2)]


def _dh_transform(a: float, d: float, alpha_rad: float, theta_rad: float) -> np.ndarray:
    ct, st = math.cos(theta_rad), math.sin(theta_rad)
    ca, sa = math.cos(alpha_rad), math.sin(alpha_rad)
    return np.array(
        [
            [ct, -st * ca, st * sa, a * ct],
            [st, ct * ca, -ct * sa, a * st],
            [0.0, sa, ca, d],
            [0.0, 0.0, 0.0, 1.0],
        ],
        dtype=np.float64,
    )


def _joint_limits_rad(link: dict[str, Any]) -> tuple[float, float]:
    jtype = str(link.get("joint_type", "revolute"))
    if jtype == "prismatic":
        return float(link.get("q_min_deg", 0.0)), float(link.get("q_max_deg", 0.25))
    return math.radians(float(link.get("q_min_deg", -180.0))), math.radians(float(link.get("q_max_deg", 180.0)))


def _clamp_q(dh_links: list[dict[str, Any]], q: np.ndarray) -> np.ndarray:
    out = np.array(q, dtype=np.float64)
    for i, link in enumerate(dh_links):
        lo, hi = _joint_limits_rad(link)
        out[i] = float(np.clip(out[i], lo, hi))
    return out


# ---------- Forward Kinematics & Jacobian ----------


def compute_fk_chain(dh_links: list[dict[str, Any]], q: np.ndarray | list[float]) -> dict[str, Any]:
    """Exact SE(3) Forward Kinematics for an arbitrary N-DOF Standard DH chain."""
    n = len(dh_links)
    T = np.eye(4, dtype=np.float64)
    transforms: list[np.ndarray] = [T.copy()]
    joint_positions: list[list[float]] = [[0.0, 0.0, 0.0]]
    joint_axes: list[list[float]] = []

    for i in range(n):
        link = dh_links[i]
        qi = float(q[i])
        jtype = str(link.get("joint_type", "revolute"))
        a = float(link.get("a", 0.0))
        d0 = float(link.get("d", 0.0))
        alpha = math.radians(float(link.get("alpha_deg", 0.0)))
        th0 = math.radians(float(link.get("theta_offset_deg", 0.0)))

        # World Z axis of frame i-1 is the actuation axis for joint i
        z_axis = T[:3, 2].copy()
        joint_axes.append([float(z_axis[0]), float(z_axis[1]), float(z_axis[2])])

        if jtype == "prismatic":
            theta = th0
            d = d0 + qi
        else:
            theta = qi + th0
            d = d0

        T = T @ _dh_transform(a, d, alpha, theta)
        transforms.append(T.copy())
        joint_positions.append([float(T[0, 3]), float(T[1, 3]), float(T[2, 3])])

    ee_rot = T[:3, :3].copy()
    ee_pos = [float(T[0, 3]), float(T[1, 3]), float(T[2, 3])]
    ee_axes = [
        [round(float(ee_rot[0, 0]), 5), round(float(ee_rot[1, 0]), 5), round(float(ee_rot[2, 0]), 5)],
        [round(float(ee_rot[0, 1]), 5), round(float(ee_rot[1, 1]), 5), round(float(ee_rot[2, 1]), 5)],
        [round(float(ee_rot[0, 2]), 5), round(float(ee_rot[1, 2]), 5), round(float(ee_rot[2, 2]), 5)],
    ]
    return {
        "transforms": transforms,
        "joint_positions": joint_positions,
        "joint_axes": joint_axes,
        "ee_pos": ee_pos,
        "ee_rot": ee_rot,
        "ee_rpy_deg": _rot_to_rpy_deg(ee_rot),
        "ee_axes": ee_axes,
        "ee_matrix": [[round(float(v), 4) for v in row] for row in T.tolist()],
    }


def compute_jacobian(
    dh_links: list[dict[str, Any]],
    q: np.ndarray | list[float],
    fk: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compute exact 6xN geometric Jacobian, Yoshikawa manipulability, and singularity status."""
    fk_data = fk if fk is not None else compute_fk_chain(dh_links, q)
    n = len(dh_links)
    J = np.zeros((6, n), dtype=np.float64)
    p_ee = np.array(fk_data["ee_pos"], dtype=np.float64)

    for i, link in enumerate(dh_links):
        z_i = np.array(fk_data["joint_axes"][i], dtype=np.float64)
        p_i = np.array(fk_data["joint_positions"][i], dtype=np.float64)
        if str(link.get("joint_type", "revolute")) == "prismatic":
            J[:3, i] = z_i
            J[3:, i] = 0.0
        else:
            J[:3, i] = np.cross(z_i, p_ee - p_i)
            J[3:, i] = z_i

    J_eval = J if n >= 6 else J[:3, :]
    sv = np.linalg.svd(J_eval, compute_uv=False)
    sigma_min = float(sv[-1]) if len(sv) > 0 else 0.0
    manipulability = float(np.prod(sv)) if len(sv) > 0 else 0.0
    return {
        "J": J,
        "sigma_min": round(sigma_min, 5),
        "manipulability": round(manipulability, 6),
        "singularity_warning": sigma_min < 0.015,
    }


# ---------- Numerical 6-DOF Damped Least Squares IK ----------


def _orientation_error(R_cur: np.ndarray, R_des: np.ndarray) -> np.ndarray:
    """Gimbal-lock-free rotation error vector in world frame."""
    return 0.5 * (
        np.cross(R_cur[:, 0], R_des[:, 0])
        + np.cross(R_cur[:, 1], R_des[:, 1])
        + np.cross(R_cur[:, 2], R_des[:, 2])
    )


def solve_ik_dls(
    dh_links: list[dict[str, Any]],
    target_pos_m: list[float],
    target_rpy_deg: list[float] | None = None,
    q_init: list[float] | np.ndarray | None = None,
    solve_orientation: bool = False,
    max_iter: int = 140,
    pos_tol_m: float = 2e-4,
    ori_tol_rad: float = 4e-3,
) -> dict[str, Any]:
    """Solve numerical 3D position or full 6-DOF pose IK via Adaptive Damped Least Squares."""
    n = len(dh_links)
    if n == 0:
        raise ValueError("Danh sách khớp DH trống.")
    p_des = np.array(target_pos_m[:3], dtype=np.float64)
    use_ori = bool(solve_orientation and target_rpy_deg is not None and n >= 6)
    R_des = _rpy_deg_to_rot(target_rpy_deg) if (use_ori and target_rpy_deg is not None) else np.eye(3)

    mid_seed = np.array([0.5 * sum(_joint_limits_rad(lk)) for lk in dh_links], dtype=np.float64)
    alt_seed = np.array(
        [0.15 if str(lk.get("joint_type", "revolute")) == "revolute" else 0.05 for lk in dh_links],
        dtype=np.float64,
    )
    seeds: list[np.ndarray] = []
    if q_init is not None and len(q_init) == n:
        seeds.append(_clamp_q(dh_links, np.array(q_init, dtype=np.float64)))
    else:
        seeds.append(_clamp_q(dh_links, mid_seed))
    seeds.append(_clamp_q(dh_links, alt_seed))
    seeds.append(_clamp_q(dh_links, -alt_seed))

    best_result: dict[str, Any] | None = None
    best_score = float("inf")

    for seed in seeds:
        q = seed.copy()
        iters = 0
        converged = False
        pos_err = 999.0
        ori_err = 0.0
        fk = compute_fk_chain(dh_links, q)
        jac = compute_jacobian(dh_links, q, fk)

        for it in range(1, max_iter + 1):
            iters = it
            p_cur = np.array(fk["ee_pos"], dtype=np.float64)
            e_pos = p_des - p_cur
            pos_err = float(np.linalg.norm(e_pos))

            if use_ori:
                e_ori = _orientation_error(fk["ee_rot"], R_des)
                ori_err = float(np.linalg.norm(e_ori))
                if pos_err <= pos_tol_m and ori_err <= ori_tol_rad:
                    converged = True
                    break
                err = np.concatenate([e_pos, e_ori * 0.45])
                J_use = jac["J"].copy()
                J_use[3:, :] *= 0.45
            else:
                ori_err = 0.0
                if pos_err <= pos_tol_m:
                    converged = True
                    break
                err = e_pos
                J_use = jac["J"][:3, :]

            # Adaptive Levenberg-Marquardt damping
            lam = 0.02 + 0.06 * min(1.0, float(np.linalg.norm(err)))
            JJt = J_use @ J_use.T + (lam * lam) * np.eye(J_use.shape[0], dtype=np.float64)
            dq = J_use.T @ np.linalg.solve(JJt, err)

            # Clamp single step magnitude to keep branch continuous
            max_step = 0.25
            dq_norm = float(np.linalg.norm(dq))
            if dq_norm > max_step:
                dq = dq * (max_step / dq_norm)

            q = _clamp_q(dh_links, q + dq)
            fk = compute_fk_chain(dh_links, q)
            jac = compute_jacobian(dh_links, q, fk)

        score = pos_err + (0.08 * ori_err if use_ori else 0.0)
        if score < best_score:
            best_score = score
            best_result = {
                "q_rad": [round(float(v), 6) for v in q.tolist()],
                "q_deg": [
                    round(float(v), 4) if str(dh_links[i].get("joint_type")) == "prismatic" else round(math.degrees(float(v)), 2)
                    for i, v in enumerate(q.tolist())
                ],
                "pos_err_mm": round(pos_err * 1000.0, 4),
                "ori_err_deg": round(math.degrees(ori_err), 3),
                "converged": converged or (pos_err < 0.002 and (not use_ori or ori_err < 0.035)),
                "iterations": iters,
                "manipulability": jac["manipulability"],
                "sigma_min": jac["sigma_min"],
                "singularity_warning": jac["singularity_warning"],
                "joint_positions": fk["joint_positions"],
                "joint_axes": [[round(float(c), 5) for c in ax] for ax in fk["joint_axes"]],
                "ee_pos": [round(v, 5) for v in fk["ee_pos"]],
                "ee_rpy_deg": fk["ee_rpy_deg"],
                "ee_axes": fk["ee_axes"],
                "ee_matrix": fk["ee_matrix"],
            }
        if best_result and best_result["converged"] and pos_err < 0.001:
            break

    assert best_result is not None
    return best_result


# ---------- Coupled Recursive Newton-Euler Inverse Dynamics (RNEA) ----------


def compute_inverse_dynamics_rne(
    dh_links: list[dict[str, Any]],
    q: np.ndarray,
    dq: np.ndarray,
    ddq: np.ndarray,
    payload_kg: float = 0.0,
    external_force_n: np.ndarray | None = None,
    viscous_b: float = 0.05,
) -> np.ndarray:
    """World-frame Recursive Newton-Euler Algorithm computing coupled joint torques/forces."""
    n = len(dh_links)
    fk = compute_fk_chain(dh_links, q)
    transforms = fk["transforms"]
    g_vec = np.array([0.0, 0.0, 9.81], dtype=np.float64)  # Proper upward base acceleration = -g

    w = [np.zeros(3, dtype=np.float64) for _ in range(n + 1)]
    alpha = [np.zeros(3, dtype=np.float64) for _ in range(n + 1)]
    a_origin = [np.zeros(3, dtype=np.float64) for _ in range(n + 1)]
    a_origin[0] = g_vec.copy()
    a_com = [np.zeros(3, dtype=np.float64) for _ in range(n)]
    p_com = [np.zeros(3, dtype=np.float64) for _ in range(n)]
    I_world = [np.zeros((3, 3), dtype=np.float64) for _ in range(n)]
    masses = np.zeros(n, dtype=np.float64)

    # Forward pass: kinematics & link CoM accelerations
    for i in range(n):
        link = dh_links[i]
        m_i = max(0.02, float(link.get("mass_kg", 0.3)))
        masses[i] = m_i
        jtype = str(link.get("joint_type", "revolute"))
        z_prev = transforms[i][:3, 2]
        p_prev = transforms[i][:3, 3]
        p_curr = transforms[i + 1][:3, 3]
        R_curr = transforms[i + 1][:3, :3]
        r_link = p_curr - p_prev
        length = max(0.04, float(np.linalg.norm(r_link)))

        if jtype == "prismatic":
            w[i + 1] = w[i].copy()
            alpha[i + 1] = alpha[i].copy()
            a_origin[i + 1] = (
                a_origin[i]
                + np.cross(alpha[i + 1], r_link)
                + np.cross(w[i + 1], np.cross(w[i + 1], r_link))
                + 2.0 * np.cross(w[i], z_prev * float(dq[i]))
                + z_prev * float(ddq[i])
            )
        else:
            w[i + 1] = w[i] + z_prev * float(dq[i])
            alpha[i + 1] = alpha[i] + z_prev * float(ddq[i]) + np.cross(w[i], z_prev * float(dq[i]))
            a_origin[i + 1] = (
                a_origin[i]
                + np.cross(alpha[i + 1], r_link)
                + np.cross(w[i + 1], np.cross(w[i + 1], r_link))
            )

        r_com = 0.5 * r_link
        p_com[i] = p_prev + r_com
        a_com[i] = (
            a_origin[i]
            + np.cross(alpha[i + 1], r_com)
            + np.cross(w[i + 1], np.cross(w[i + 1], r_com))
        )
        # Slender cylindrical link inertia tensor rotated into world frame
        I_trans = (1.0 / 12.0) * m_i * (length * length)
        I_axial = max(1e-4, 0.5 * m_i * (0.028 * 0.028))
        I_local = np.diag([I_trans, I_trans, I_axial])
        I_world[i] = R_curr @ I_local @ R_curr.T

    # Backward pass: forces & moments from tip payload back to base
    f_tip = np.zeros(3, dtype=np.float64)
    if payload_kg > 1e-6:
        f_tip += float(payload_kg) * a_origin[n]
    if external_force_n is not None:
        f_tip -= np.array(external_force_n[:3], dtype=np.float64)

    f_next = f_tip
    n_next = np.zeros(3, dtype=np.float64)
    tau = np.zeros(n, dtype=np.float64)

    for i in range(n - 1, -1, -1):
        link = dh_links[i]
        m_i = masses[i]
        p_prev = transforms[i][:3, 3]
        p_curr = transforms[i + 1][:3, 3]
        z_prev = transforms[i][:3, 2]
        r_prev_to_com = p_com[i] - p_prev
        r_com_to_curr = p_curr - p_com[i]

        F_i = m_i * a_com[i]
        N_i = I_world[i] @ alpha[i + 1] + np.cross(w[i + 1], I_world[i] @ w[i + 1])

        f_i = f_next + F_i
        n_i = n_next + N_i + np.cross(r_prev_to_com, f_i) + np.cross(r_com_to_curr, f_next)

        if str(link.get("joint_type", "revolute")) == "prismatic":
            tau[i] = float(np.dot(f_i, z_prev)) + viscous_b * float(dq[i]) * 10.0
        else:
            tau[i] = float(np.dot(n_i, z_prev)) + viscous_b * float(dq[i])

        f_next = f_i
        n_next = n_i

    return tau


# ---------- Multi-Waypoint Minimum-Jerk Quintic Trajectory Planner ----------


def _quintic_scaling(u: float) -> tuple[float, float, float]:
    """Return (s, ds/du, d2s/du2) for minimum-jerk 5th-order polynomial on u in [0, 1]."""
    u2 = u * u
    u3 = u2 * u
    u4 = u3 * u
    u5 = u4 * u
    s = 10.0 * u3 - 15.0 * u4 + 6.0 * u5
    ds = 30.0 * u2 - 60.0 * u3 + 30.0 * u4
    dds = 60.0 * u - 180.0 * u2 + 120.0 * u3
    return s, ds, dds


def _so3_interpolate(R0: np.ndarray, R1: np.ndarray, s: float) -> np.ndarray:
    rel = R0.T @ R1
    log_rel = logm(rel)
    if np.iscomplexobj(log_rel):
        log_rel = np.real(log_rel)
    step = expm(log_rel * s)
    if np.iscomplexobj(step):
        step = np.real(step)
    return R0 @ step


def generate_robotics_firmware(
    name: str,
    dh_links: list[dict[str, Any]],
    wp_q_solutions: list[list[float]],
    wp_durations: list[float],
    waypoints: list[dict[str, Any]],
    payload_kg: float,
) -> dict[str, str]:
    """Generate 4 deployable MIMO firmware/robotics targets (ESP32, STM32 HAL, ROS2, MATLAB)."""
    n = len(dh_links)
    n_wp = len(wp_q_solutions)
    n_seg = max(1, n_wp - 1)
    safe_sym = re.sub(r"[^a-zA-Z0-9_]+", "_", name).strip("_") or "robocad_robot"

    def fmt_arr(vals: list[float]) -> str:
        return ", ".join(f"{float(v):.6f}f" for v in vals)

    dh_a = [float(lk.get("a", 0.0)) for lk in dh_links]
    dh_d = [float(lk.get("d", 0.0)) for lk in dh_links]
    dh_alpha = [math.radians(float(lk.get("alpha_deg", 0.0))) for lk in dh_links]
    dh_th0 = [math.radians(float(lk.get("theta_offset_deg", 0.0))) for lk in dh_links]
    is_prism = [1 if str(lk.get("joint_type", "revolute")) == "prismatic" else 0 for lk in dh_links]
    q_min = [_joint_limits_rad(lk)[0] for lk in dh_links]
    q_max = [_joint_limits_rad(lk)[1] for lk in dh_links]
    tau_max = [float(lk.get("max_torque_nm", 20.0)) for lk in dh_links]
    seg_durs = [max(0.15, float(wp_durations[i])) for i in range(1, n_wp)] if n_wp >= 2 else [1.0]
    total_dur = sum(seg_durs)

    wp_rows = "\n".join(f"    {{{fmt_arr(row)}}}," for row in wp_q_solutions)

    # 1) STM32 HAL / Zero-Alloc C99/C++17 Compatible Header (.h) — also compiled by g++ SIL
    stm32_c = f"""// RoboCAD Studio — Zero-Alloc MIMO Controller Header (STM32 HAL / C99 / C++17)
// Model: {name} | DOF: {n} | Waypoints: {n_wp} | Payload: {payload_kg:.2f} kg
#pragma once
#include <math.h>

#ifdef __cplusplus
extern "C" {{
#endif

#define ROBOCAD_DOF {n}
#define ROBOCAD_NUM_WP {n_wp}
#define ROBOCAD_NUM_SEG {n_seg}
#define ROBOCAD_TOTAL_DUR_S {total_dur:.6f}f

static const float ROBOCAD_DH_A[ROBOCAD_DOF]       = {{{fmt_arr(dh_a)}}};
static const float ROBOCAD_DH_D[ROBOCAD_DOF]       = {{{fmt_arr(dh_d)}}};
static const float ROBOCAD_DH_ALPHA[ROBOCAD_DOF]   = {{{fmt_arr(dh_alpha)}}};
static const float ROBOCAD_DH_TH0[ROBOCAD_DOF]     = {{{fmt_arr(dh_th0)}}};
static const int   ROBOCAD_IS_PRISM[ROBOCAD_DOF]   = {{{", ".join(str(x) for x in is_prism)}}};
static const float ROBOCAD_Q_MIN[ROBOCAD_DOF]      = {{{fmt_arr(q_min)}}};
static const float ROBOCAD_Q_MAX[ROBOCAD_DOF]      = {{{fmt_arr(q_max)}}};
static const float ROBOCAD_TAU_MAX[ROBOCAD_DOF]    = {{{fmt_arr(tau_max)}}};
static const float ROBOCAD_SEG_DUR[ROBOCAD_NUM_SEG] = {{{fmt_arr(seg_durs)}}};

static const float ROBOCAD_WP_Q[ROBOCAD_NUM_WP][ROBOCAD_DOF] = {{
{wp_rows}
}};

static inline void robocad_mat4_mul(const float A[16], const float B[16], float C[16]) {{
    for (int r = 0; r < 4; ++r) {{
        for (int c = 0; c < 4; ++c) {{
            float s = 0.0f;
            for (int k = 0; k < 4; ++k) s += A[r * 4 + k] * B[k * 4 + c];
            C[r * 4 + c] = s;
        }}
    }}
}}

// Exact SE(3) Standard DH Forward Kinematics -> ee_pos[3] (meters)
static inline void robocad_fk(const float q[ROBOCAD_DOF], float ee_pos[3]) {{
    float T[16] = {{
        1.0f, 0.0f, 0.0f, 0.0f,
        0.0f, 1.0f, 0.0f, 0.0f,
        0.0f, 0.0f, 1.0f, 0.0f,
        0.0f, 0.0f, 0.0f, 1.0f
    }};
    float Ti[16];
    float Tnext[16];
    for (int i = 0; i < ROBOCAD_DOF; ++i) {{
        const float theta = ROBOCAD_IS_PRISM[i] ? ROBOCAD_DH_TH0[i] : (q[i] + ROBOCAD_DH_TH0[i]);
        const float d     = ROBOCAD_IS_PRISM[i] ? (ROBOCAD_DH_D[i] + q[i]) : ROBOCAD_DH_D[i];
        const float a     = ROBOCAD_DH_A[i];
        const float ct = cosf(theta), st = sinf(theta);
        const float ca = cosf(ROBOCAD_DH_ALPHA[i]), sa = sinf(ROBOCAD_DH_ALPHA[i]);
        Ti[0]  = ct;   Ti[1]  = -st * ca; Ti[2]  =  st * sa; Ti[3]  = a * ct;
        Ti[4]  = st;   Ti[5]  =  ct * ca; Ti[6]  = -ct * sa; Ti[7]  = a * st;
        Ti[8]  = 0.0f; Ti[9]  =  sa;      Ti[10] =  ca;      Ti[11] = d;
        Ti[12] = 0.0f; Ti[13] =  0.0f;    Ti[14] =  0.0f;    Ti[15] = 1.0f;
        robocad_mat4_mul(T, Ti, Tnext);
        for (int k = 0; k < 16; ++k) T[k] = Tnext[k];
    }}
    ee_pos[0] = T[3];
    ee_pos[1] = T[7];
    ee_pos[2] = T[11];
}}

// Evaluate minimum-jerk quintic joint trajectory at mission time t_s
static inline void robocad_eval_mission(float t_s, float q_des[ROBOCAD_DOF], float dq_des[ROBOCAD_DOF]) {{
    if (ROBOCAD_NUM_WP < 2 || t_s <= 0.0f) {{
        for (int j = 0; j < ROBOCAD_DOF; ++j) {{
            q_des[j] = ROBOCAD_WP_Q[0][j];
            dq_des[j] = 0.0f;
        }}
        return;
    }}
    float acc = 0.0f;
    for (int seg = 0; seg < ROBOCAD_NUM_SEG; ++seg) {{
        const float dur = ROBOCAD_SEG_DUR[seg];
        if (t_s <= acc + dur || seg == ROBOCAD_NUM_SEG - 1) {{
            float u = (t_s - acc) / dur;
            if (u < 0.0f) u = 0.0f;
            if (u > 1.0f) u = 1.0f;
            const float u2 = u * u, u3 = u2 * u, u4 = u3 * u, u5 = u4 * u;
            const float s  = 10.0f * u3 - 15.0f * u4 + 6.0f * u5;
            const float ds = (30.0f * u2 - 60.0f * u3 + 30.0f * u4) / dur;
            for (int j = 0; j < ROBOCAD_DOF; ++j) {{
                const float delta = ROBOCAD_WP_Q[seg + 1][j] - ROBOCAD_WP_Q[seg][j];
                q_des[j]  = ROBOCAD_WP_Q[seg][j] + s * delta;
                dq_des[j] = ds * delta;
            }}
            return;
        }}
        acc += dur;
    }}
}}

// Call inside STM32 200Hz Timer ISR (HAL_TIM_PeriodElapsedCallback)
static inline void robocad_step_200hz(
    float t_s,
    const float q_meas[ROBOCAD_DOF],
    const float dq_meas[ROBOCAD_DOF],
    const float kp[ROBOCAD_DOF],
    const float kd[ROBOCAD_DOF],
    const float tau_ff[ROBOCAD_DOF],
    float tau_out[ROBOCAD_DOF]
) {{
    float q_des[ROBOCAD_DOF];
    float dq_des[ROBOCAD_DOF];
    robocad_eval_mission(t_s, q_des, dq_des);
    for (int j = 0; j < ROBOCAD_DOF; ++j) {{
        float q_safe = q_des[j];
        if (q_safe < ROBOCAD_Q_MIN[j]) q_safe = ROBOCAD_Q_MIN[j];
        if (q_safe > ROBOCAD_Q_MAX[j]) q_safe = ROBOCAD_Q_MAX[j];
        float u = kp[j] * (q_safe - q_meas[j]) + kd[j] * (dq_des[j] - dq_meas[j]);
        if (tau_ff) u += tau_ff[j];
        if (u > ROBOCAD_TAU_MAX[j]) u = ROBOCAD_TAU_MAX[j];
        if (u < -ROBOCAD_TAU_MAX[j]) u = -ROBOCAD_TAU_MAX[j];
        tau_out[j] = u;
    }}
}}

#ifdef __cplusplus
}}
#endif
"""

    # 2) ESP32 / Arduino FreeRTOS Firmware (.ino)
    esp32_cpp = f"""// RoboCAD Studio — ESP32 FreeRTOS 200Hz MIMO Robotics Firmware (.ino)
// Model: {name} | DOF: {n} | Flash directly via Arduino IDE / PlatformIO
#include <Arduino.h>
#include "robocad_mimo_controller.h"  // Paste STM32 HAL (.h) tab beside this sketch

static float g_kp[ROBOCAD_DOF] = {{{", ".join("42.0f" for _ in range(n))}}};
static float g_kd[ROBOCAD_DOF] = {{{", ".join("4.5f" for _ in range(n))}}};
static float g_q_meas[ROBOCAD_DOF]  = {{0}};
static float g_dq_meas[ROBOCAD_DOF] = {{0}};
static float g_tau_out[ROBOCAD_DOF] = {{0}};
static float g_t_s = 0.0f;

// Replace with your real encoder/CAN/Modbus/dynamixel reader
void read_joint_sensors(float q[ROBOCAD_DOF], float dq[ROBOCAD_DOF]) {{
    for (int j = 0; j < ROBOCAD_DOF; ++j) {{
        // TODO: read joint j position (rad or m) & velocity
        (void)q[j]; (void)dq[j];
    }}
}}

// Replace with your real motor driver (FOC / PWM / CAN / Servo bus)
void write_joint_efforts(const float tau[ROBOCAD_DOF]) {{
    for (int j = 0; j < ROBOCAD_DOF; ++j) {{
        // TODO: send tau[j] (N.m or N) to actuator j
        (void)tau[j];
    }}
}}

void control_task_200hz(void* pvParameters) {{
    (void)pvParameters;
    const TickType_t period = pdMS_TO_TICKS(5);  // 200 Hz deterministic loop
    TickType_t last_wake = xTaskGetTickCount();
    for (;;) {{
        read_joint_sensors(g_q_meas, g_dq_meas);
        robocad_step_200hz(g_t_s, g_q_meas, g_dq_meas, g_kp, g_kd, nullptr, g_tau_out);
        write_joint_efforts(g_tau_out);
        g_t_s += 0.005f;
        if (g_t_s > ROBOCAD_TOTAL_DUR_S) g_t_s = 0.0f;
        vTaskDelayUntil(&last_wake, period);
    }}
}}

void setup() {{
    Serial.begin(115200);
    xTaskCreatePinnedToCore(control_task_200hz, "{safe_sym}_ctrl", 8192, nullptr, 5, nullptr, 1);
}}

void loop() {{
    float ee[3];
    robocad_fk(g_q_meas, ee);
    Serial.printf("t=%.2f EE=[%.3f, %.3f, %.3f] m\\n", g_t_s, ee[0], ee[1], ee[2]);
    delay(100);
}}
"""

    # 3) ROS2 rclpy MIMO Effort Controller Node (.py)
    joint_names_list = [str(lk.get("name", f"joint_{i+1}")) for i, lk in enumerate(dh_links)]
    ros2_py = f'''"""RoboCAD Studio — ROS2 rclpy MIMO Quintic Trajectory Controller Node.
Model: {name} | DOF: {n} | Total Mission Duration: {total_dur:.2f} s
"""
import math
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import JointState
from std_msgs.msg import Float64MultiArray

JOINT_NAMES = {joint_names_list!r}
WAYPOINTS_Q = {[[round(v, 6) for v in row] for row in wp_q_solutions]!r}
SEG_DURATIONS = {[round(d, 4) for d in seg_durs]!r}
TAU_MAX = {tau_max!r}
KP = {[42.0] * n!r}
KD = {[4.5] * n!r}


def eval_quintic(t_s: float):
    if len(WAYPOINTS_Q) < 2 or t_s <= 0.0:
        return list(WAYPOINTS_Q[0]), [0.0] * len(JOINT_NAMES)
    acc = 0.0
    for seg, dur in enumerate(SEG_DURATIONS):
        if t_s <= acc + dur or seg == len(SEG_DURATIONS) - 1:
            u = max(0.0, min(1.0, (t_s - acc) / max(1e-4, dur)))
            s = 10.0 * u**3 - 15.0 * u**4 + 6.0 * u**5
            ds = (30.0 * u**2 - 60.0 * u**3 + 30.0 * u**4) / max(1e-4, dur)
            q_d = [WAYPOINTS_Q[seg][j] + s * (WAYPOINTS_Q[seg + 1][j] - WAYPOINTS_Q[seg][j]) for j in range(len(JOINT_NAMES))]
            dq_d = [ds * (WAYPOINTS_Q[seg + 1][j] - WAYPOINTS_Q[seg][j]) for j in range(len(JOINT_NAMES))]
            return q_d, dq_d
        acc += dur
    return list(WAYPOINTS_Q[-1]), [0.0] * len(JOINT_NAMES)


class RoboCADMimoControllerNode(Node):
    def __init__(self):
        super().__init__("{safe_sym.lower()}_controller")
        self.q_meas = list(WAYPOINTS_Q[0])
        self.dq_meas = [0.0] * len(JOINT_NAMES)
        self.t_s = 0.0
        self.total_dur = sum(SEG_DURATIONS)
        self.sub = self.create_subscription(JointState, "/joint_states", self._on_state, 10)
        self.pub = self.create_publisher(Float64MultiArray, "/joint_group_effort_controller/commands", 10)
        self.timer = self.create_timer(0.005, self._on_tick)  # 200 Hz

    def _on_state(self, msg: JointState):
        for j, name in enumerate(JOINT_NAMES):
            if name in msg.name:
                idx = msg.name.index(name)
                if idx < len(msg.position):
                    self.q_meas[j] = msg.position[idx]
                if idx < len(msg.velocity):
                    self.dq_meas[j] = msg.velocity[idx]

    def _on_tick(self):
        q_d, dq_d = eval_quintic(self.t_s)
        efforts = []
        for j in range(len(JOINT_NAMES)):
            u = KP[j] * (q_d[j] - self.q_meas[j]) + KD[j] * (dq_d[j] - self.dq_meas[j])
            efforts.append(max(-TAU_MAX[j], min(TAU_MAX[j], u)))
        out = Float64MultiArray()
        out.data = efforts
        self.pub.publish(out)
        self.t_s = (self.t_s + 0.005) % max(0.2, self.total_dur)


def main():
    rclpy.init()
    node = RoboCADMimoControllerNode()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == "__main__":
    main()
'''

    # 4) MATLAB Robotics System Toolbox Script (.m)
    dh_mat_rows = "\n".join(
        f"    {float(lk.get('a',0)):.4f}, {math.radians(float(lk.get('alpha_deg',0))):.6f}, {float(lk.get('d',0)):.4f}, {math.radians(float(lk.get('theta_offset_deg',0))):.6f}; % {lk.get('name','')}"
        for lk in dh_links
    )
    wp_mat_rows = "\n".join("    " + ", ".join(f"{v:.5f}" for v in row) + ";" for row in wp_q_solutions)
    tpts = [0.0]
    for d in seg_durs:
        tpts.append(round(tpts[-1] + d, 4))
    matlab_m = f"""% RoboCAD Studio — MATLAB Robotics System Toolbox Export
% Model: {name} | DOF: {n} | Payload: {payload_kg:.2f} kg
clear; clc; close all;

dhparams = [
{dh_mat_rows}
];

robot = rigidBodyTree('DataFormat', 'row');
parentName = 'base';
for i = 1:{n}
    body = rigidBody(sprintf('link_%d', i));
    jnt  = rigidBodyJoint(sprintf('joint_%d', i), '{"revolute"}' );
    setFixedTransform(jnt, dhparams(i,:), 'dh');
    body.Joint = jnt;
    body.Mass = {float(dh_links[0].get('mass_kg', 0.5)):.3f};
    addBody(robot, body, parentName);
    parentName = body.Name;
end

waypointsQ = [
{wp_mat_rows}
]';
tpts = [{', '.join(str(x) for x in tpts)}];
tvec = 0:0.02:tpts(end);
[q, qd, qdd] = quinticpolytraj(waypointsQ, tpts, tvec);

tau = zeros(size(q));
for k = 1:length(tvec)
    tau(:, k) = inverseDynamics(robot, q(:, k)', qd(:, k)', qdd(:, k)')';
end

figure('Name', '{name}');
subplot(2,1,1); plot(tvec, rad2deg(q), 'LineWidth', 1.4); grid on;
xlabel('Time (s)'); ylabel('Joint Angle (deg)'); title('Quintic Joint Trajectory');
subplot(2,1,2); plot(tvec, tau, 'LineWidth', 1.4); grid on;
xlabel('Time (s)'); ylabel('Torque (N.m)'); title('RNE Inverse Dynamics Torque');
"""

    return {
        "esp32_cpp": esp32_cpp,
        "stm32_c": stm32_c,
        "ros2_py": ros2_py,
        "matlab_m": matlab_m,
    }


def _point_in_aabb(pt: np.ndarray, center: np.ndarray, half: np.ndarray, clearance: float) -> bool:
    return bool(np.all(np.abs(pt - center) <= (half + clearance)))


def _segment_hits_obstacle(
    p0: list[float],
    p1: list[float],
    obstacles_3d: list[dict[str, Any]],
    clearance_m: float = 0.025,
) -> dict[str, Any] | None:
    a = np.asarray(p0, dtype=np.float64)
    b = np.asarray(p1, dtype=np.float64)
    for obs in obstacles_3d:
        c = np.asarray(obs.get("center_m", [0.0, 0.0, 0.0]), dtype=np.float64)
        half = np.asarray(obs.get("size_m", [0.06, 0.06, 0.06]), dtype=np.float64) * 0.5
        for alpha in (0.15, 0.3, 0.45, 0.5, 0.6, 0.75, 0.9):
            if _point_in_aabb(a + alpha * (b - a), c, half, clearance_m):
                return obs
    return None


def _chain_collides_obstacles(
    joint_positions: list[list[float]],
    obstacles_3d: list[dict[str, Any]],
    clearance_m: float = 0.022,
) -> bool:
    if not obstacles_3d or len(joint_positions) < 2:
        return False
    for i in range(len(joint_positions) - 1):
        if _segment_hits_obstacle(joint_positions[i], joint_positions[i + 1], obstacles_3d, clearance_m) is not None:
            return True
    return False


def extract_dh_from_assembly(items: list[dict[str, Any]]) -> dict[str, Any]:
    """Build a runnable DH kinematic chain from Tab 3 Assembly actuators & structural links."""
    visible = [it for it in (items or []) if not it.get("hidden")]
    if len(visible) < 2:
        raise ValueError("Cần ít nhất 2 chi tiết hiển thị ở Tab 3 để trích xuất chuỗi động học DH.")

    # Prefer actuators/motors sorted outward from origin; fall back to largest non-wheel items
    actuators = [it for it in visible if str(it.get("category")) in ("actuator", "motor")]
    source = actuators if len(actuators) >= 2 else [it for it in visible if str(it.get("category")) != "wheel"]
    source = sorted(
        source,
        key=lambda it: float(np.linalg.norm(np.asarray(it.get("pos_mm", [0.0, 0.0, 0.0]), dtype=np.float64))),
    )[:6]
    if len(source) < 2:
        raise ValueError("Không đủ khớp/linh kiện hợp lệ ở Tab 3.")

    dh_links: list[dict[str, Any]] = []
    prev_pos = np.array([0.0, 0.0, 0.0], dtype=np.float64)
    for i, it in enumerate(source):
        pos = np.asarray(it.get("pos_mm", [0.0, 0.0, 0.0]), dtype=np.float64) / 1000.0
        delta = pos - prev_pos
        horiz = max(0.06, float(math.hypot(delta[0], delta[1]))) if i > 0 else 0.0
        vert = max(0.05, abs(float(delta[2]))) if i == 0 else float(delta[2])
        mass_kg = max(0.08, float(it.get("mass_g", 180.0)) / 1000.0)
        raw_nm = re.sub(r"[^a-zA-Z0-9_]+", "_", str(it.get("name") or f"J{i+1}")).strip("_")[:18]
        dh_links.append(
            {
                "name": f"J{i+1}_{raw_nm}",
                "joint_type": "revolute",
                "a": round(horiz, 4),
                "d": round(vert if i == 0 else 0.0, 4),
                "alpha_deg": 90.0 if i == 0 else 0.0,
                "theta_offset_deg": 0.0,
                "mass_kg": round(mass_kg, 3),
                "q_min_deg": -150.0,
                "q_max_deg": 150.0,
                "max_vel_rps": 5.0,
                "max_torque_nm": 12.0,
            }
        )
        prev_pos = pos

    total_reach = sum(math.hypot(lk["a"], lk["d"]) for lk in dh_links)
    r_wp = max(0.12, total_reach * 0.58)
    z0 = max(0.1, dh_links[0]["d"] + 0.05)
    waypoints = [
        {"name": "Tab3_Home", "pos_m": [round(r_wp * 0.75, 3), round(-r_wp * 0.4, 3), round(z0 + 0.08, 3)], "rpy_deg": [180.0, 0.0, 0.0], "duration_s": 0.0},
        {"name": "Tab3_Pick", "pos_m": [round(r_wp * 0.85, 3), round(r_wp * 0.35, 3), round(z0, 3)], "rpy_deg": [180.0, 0.0, 0.0], "duration_s": 1.2},
        {"name": "Tab3_Place", "pos_m": [round(r_wp * 0.45, 3), round(r_wp * 0.75, 3), round(z0 + 0.06, 3)], "rpy_deg": [180.0, 0.0, 0.0], "duration_s": 1.2},
    ]
    return {
        "name": f"Robot Tab 3 ({len(dh_links)}-DOF)",
        "dh_links": dh_links,
        "waypoints": waypoints,
        "payload_kg": 0.3,
    }


def plan_robotics_trajectory(
    name: str,
    dh_links: list[dict[str, Any]],
    waypoints: list[dict[str, Any]],
    space: str = "joint",
    solve_orientation: bool = False,
    payload_kg: float = 0.0,
    dt_s: float = 0.025,
    obstacles_3d: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Plan smooth N-DOF quintic trajectory with optional 3D obstacle avoidance, RNE dynamics & 4-target firmware."""
    n = len(dh_links)
    if n < 1:
        raise ValueError("Cần ít nhất 1 khớp DH.")
    if len(waypoints) < 2:
        raise ValueError("Cần ít nhất 2 điểm Waypoint 3D để quy hoạch quỹ đạo.")

    dt = max(0.01, min(0.08, float(dt_s)))
    use_space = "cartesian" if space == "cartesian" else "joint"
    obs_list = obstacles_3d or []
    avoidance_rerouted = False

    # 0) Collision-Aware Via-Point Insertion (MoveIt-style obstacle clearance rerouting)
    expanded_wps: list[dict[str, Any]] = []
    for idx, wp in enumerate(waypoints):
        if idx > 0 and obs_list:
            prev_wp = waypoints[idx - 1]
            p0 = [float(x) for x in prev_wp.get("pos_m", [0.0, 0.0, 0.0])]
            p1 = [float(x) for x in wp.get("pos_m", [0.0, 0.0, 0.0])]
            hit_obs = _segment_hits_obstacle(p0, p1, obs_list, clearance_m=0.035)
            if hit_obs is not None:
                c = hit_obs.get("center_m", [0.0, 0.0, 0.2])
                sz = hit_obs.get("size_m", [0.08, 0.08, 0.16])
                safe_z = float(c[2]) + float(sz[2]) * 0.5 + 0.085
                via_pos = [
                    round((p0[0] + p1[0]) * 0.5, 4),
                    round((p0[1] + p1[1]) * 0.5, 4),
                    round(max(safe_z, max(p0[2], p1[2]) + 0.06), 4),
                ]
                expanded_wps.append(
                    {
                        "name": f"Avoid_{idx}",
                        "pos_m": via_pos,
                        "rpy_deg": list(wp.get("rpy_deg", [180.0, 0.0, 0.0])),
                        "duration_s": max(0.55, float(wp.get("duration_s", 1.0)) * 0.6),
                    }
                )
                avoidance_rerouted = True
        expanded_wps.append(wp)

    # 1) Solve IK at every waypoint (warm-started continuously)
    wp_ik: list[dict[str, Any]] = []
    q_prev: list[float] | None = None
    for idx, wp in enumerate(expanded_wps):
        pos = [float(x) for x in wp.get("pos_m", [0.2, 0.0, 0.2])]
        rpy = [float(x) for x in wp.get("rpy_deg", [180.0, 0.0, 0.0])]
        ik = solve_ik_dls(
            dh_links=dh_links,
            target_pos_m=pos,
            target_rpy_deg=rpy,
            q_init=q_prev,
            solve_orientation=solve_orientation,
        )
        wp_ik.append(
            {
                "name": str(wp.get("name", f"WP{idx+1}")),
                "pos_m": pos,
                "rpy_deg": rpy,
                "duration_s": 0.0 if idx == 0 else max(0.25, float(wp.get("duration_s", 1.0))),
                "q_rad": ik["q_rad"],
                "q_deg": ik["q_deg"],
                "pos_err_mm": ik["pos_err_mm"],
                "ori_err_deg": ik["ori_err_deg"],
                "converged": ik["converged"],
                "ee_rot": _rpy_deg_to_rot(ik["ee_rpy_deg"]),
            }
        )
        q_prev = ik["q_rad"]

    wp_q_solutions = [w["q_rad"] for w in wp_ik]
    wp_durations = [w["duration_s"] for w in wp_ik]

    # 2) Sample trajectory (Joint Space or Cartesian 3D Straight-Line Space)
    t_list: list[float] = []
    q_arr_list: list[np.ndarray] = []
    dq_arr_list: list[np.ndarray] = []
    ddq_arr_list: list[np.ndarray] = []
    t_cursor = 0.0
    q_warm = np.array(wp_ik[0]["q_rad"], dtype=np.float64)

    for seg in range(len(wp_ik) - 1):
        w0 = wp_ik[seg]
        w1 = wp_ik[seg + 1]
        T_seg = max(0.25, float(w1["duration_s"]))
        steps = max(8, int(round(T_seg / dt)))
        q0 = np.array(w0["q_rad"], dtype=np.float64)
        q1 = np.array(w1["q_rad"], dtype=np.float64)
        p0 = np.array(w0["pos_m"], dtype=np.float64)
        p1 = np.array(w1["pos_m"], dtype=np.float64)
        R0 = w0["ee_rot"]
        R1 = w1["ee_rot"]

        start_k = 0 if seg == 0 else 1
        for k in range(start_k, steps + 1):
            u = k / steps
            s, ds_du, dds_du2 = _quintic_scaling(u)
            t_cur = t_cursor + u * T_seg
            if use_space == "joint":
                delta = q1 - q0
                q_k = q0 + s * delta
                dq_k = (ds_du / T_seg) * delta
                ddq_k = (dds_du2 / (T_seg * T_seg)) * delta
            else:
                p_k = p0 + s * (p1 - p0)
                if solve_orientation and n >= 6:
                    R_k = _so3_interpolate(R0, R1, s)
                    rpy_k = _rot_to_rpy_deg(R_k)
                else:
                    rpy_k = w0["rpy_deg"]
                ik_k = solve_ik_dls(
                    dh_links=dh_links,
                    target_pos_m=p_k.tolist(),
                    target_rpy_deg=rpy_k,
                    q_init=q_warm,
                    solve_orientation=solve_orientation,
                    max_iter=45,
                )
                q_k = np.array(ik_k["q_rad"], dtype=np.float64)
                q_warm = q_k
                dq_k = np.zeros(n, dtype=np.float64)
                ddq_k = np.zeros(n, dtype=np.float64)

            t_list.append(t_cur)
            q_arr_list.append(q_k)
            dq_arr_list.append(dq_k)
            ddq_arr_list.append(ddq_k)
        t_cursor += T_seg

    q_mat = np.vstack(q_arr_list)
    t_vec = np.array(t_list, dtype=np.float64)

    if use_space == "cartesian" and len(t_vec) >= 3:
        dq_mat = np.gradient(q_mat, t_vec, axis=0)
        ddq_mat = np.gradient(dq_mat, t_vec, axis=0)
    else:
        dq_mat = np.vstack(dq_arr_list)
        ddq_mat = np.vstack(ddq_arr_list)

    # 3) Evaluate FK, Jacobian & RNEA coupled inverse dynamics at every frame
    frames: list[dict[str, Any]] = []
    tau_mat = np.zeros_like(q_mat)
    singularity_frames = 0
    min_manip = float("inf")

    for k in range(len(t_vec)):
        qk = q_mat[k]
        dqk = dq_mat[k]
        ddqk = ddq_mat[k]
        fk = compute_fk_chain(dh_links, qk)
        jac = compute_jacobian(dh_links, qk, fk)
        tau_k = compute_inverse_dynamics_rne(dh_links, qk, dqk, ddqk, payload_kg=payload_kg)
        tau_mat[k] = tau_k

        if jac["singularity_warning"]:
            singularity_frames += 1
        if jac["manipulability"] < min_manip:
            min_manip = jac["manipulability"]
        is_col = _chain_collides_obstacles(fk["joint_positions"], obs_list) if obs_list else False

        frames.append(
            {
                "t": round(float(t_vec[k]), 4),
                "q_rad": [round(float(v), 5) for v in qk.tolist()],
                "q_deg": [
                    round(float(v), 4) if str(dh_links[i].get("joint_type")) == "prismatic" else round(math.degrees(float(v)), 2)
                    for i, v in enumerate(qk.tolist())
                ],
                "joint_positions": [[round(c, 5) for c in pt] for pt in fk["joint_positions"]],
                "joint_axes": [[round(float(c), 5) for c in ax] for ax in fk["joint_axes"]],
                "ee_pos": [round(c, 5) for c in fk["ee_pos"]],
                "ee_rpy_deg": fk["ee_rpy_deg"],
                "ee_axes": fk["ee_axes"],
                "ee_matrix": fk["ee_matrix"],
                "tau": [round(float(v), 3) for v in tau_k.tolist()],
                "manipulability": jac["manipulability"],
                "singularity": jac["singularity_warning"],
                "collision": is_col,
            }
        )

    # 4) Aggregate per-joint torque, velocity, power for Tab 6 Sizing Bridge
    joint_stats: list[dict[str, Any]] = []
    for i, lk in enumerate(dh_links):
        jtype = str(lk.get("joint_type", "revolute"))
        t_col = tau_mat[:, i]
        dq_col = dq_mat[:, i]
        peak_tau = float(np.max(np.abs(t_col)))
        rms_tau = float(np.sqrt(np.mean(t_col * t_col)))
        peak_vel = float(np.max(np.abs(dq_col)))
        peak_rpm = peak_vel * 60.0 / (2.0 * math.pi) if jtype == "revolute" else peak_vel * 60.0
        peak_power = float(np.max(np.abs(t_col * dq_col)))
        max_lim = max(0.1, float(lk.get("max_torque_nm", 20.0)))
        util_pct = (peak_tau / max_lim) * 100.0
        joint_stats.append(
            {
                "index": i,
                "name": str(lk.get("name", f"J{i+1}")),
                "joint_type": jtype,
                "peak_torque_nm": round(peak_tau, 3),
                "rms_torque_nm": round(rms_tau, 3),
                "peak_vel_rpm": round(peak_rpm, 1),
                "peak_power_w": round(peak_power, 2),
                "limit_nm": round(max_lim, 2),
                "torque_util_pct": round(util_pct, 1),
                "limit_warning": util_pct > 95.0,
            }
        )

    # 5) Generate 4-target deployable MIMO firmware
    code_bundle = generate_robotics_firmware(
        name=name,
        dh_links=dh_links,
        wp_q_solutions=wp_q_solutions,
        wp_durations=wp_durations,
        waypoints=waypoints,
        payload_kg=payload_kg,
    )

    max_ik_err = max((w["pos_err_mm"] for w in wp_ik), default=0.0)
    overall_peak_tau = max((js["peak_torque_nm"] for js in joint_stats), default=0.0)
    overall_peak_rpm = max((js["peak_vel_rpm"] for js in joint_stats), default=0.0)
    overall_peak_power = max((js["peak_power_w"] for js in joint_stats), default=0.0)

    collision_frames = sum(1 for f in frames if f.get("collision"))
    return {
        "name": name,
        "dof": n,
        "space": use_space,
        "solve_orientation": solve_orientation,
        "payload_kg": payload_kg,
        "dh_links": dh_links,
        "obstacles_3d": obs_list,
        "avoidance_rerouted": avoidance_rerouted,
        "collision_frames": collision_frames,
        "waypoints_solved": [
            {
                "name": w["name"],
                "pos_m": w["pos_m"],
                "rpy_deg": w["rpy_deg"],
                "duration_s": w["duration_s"],
                "q_deg": w["q_deg"],
                "pos_err_mm": w["pos_err_mm"],
                "ori_err_deg": w["ori_err_deg"],
                "converged": w["converged"],
            }
            for w in wp_ik
        ],
        "summary": {
            "total_duration_s": round(float(t_vec[-1]), 3),
            "sample_count": len(frames),
            "max_ik_err_mm": round(float(max_ik_err), 4),
            "min_manipulability": round(float(min_manip if math.isfinite(min_manip) else 0.0), 6),
            "singularity_frames": singularity_frames,
            "overall_peak_torque_nm": round(overall_peak_tau, 3),
            "overall_peak_rpm": round(overall_peak_rpm, 1),
            "overall_peak_power_w": round(overall_peak_power, 2),
        },
        "joint_stats": joint_stats,
        "frames": frames,
        "t": [f["t"] for f in frames],
        "q_deg_series": {
            str(dh_links[i].get("name", f"J{i+1}")): [f["q_deg"][i] for f in frames]
            for i in range(n)
        },
        "tau_series": {
            str(dh_links[i].get("name", f"J{i+1}")): [f["tau"][i] for f in frames]
            for i in range(n)
        },
        "code": code_bundle,
    }


def verify_robotics_firmware_cpp(
    stm32_header_code: str,
    ref_frames: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compile generated C/C++ MIMO header with native g++ and verify 3D FK trajectory vs Python."""
    gpp = _find_gpp()
    if not gpp:
        return {
            "status": "FAILED",
            "backend_used": "g++ not found",
            "compile_time_ms": 0.0,
            "exec_time_ms": 0.0,
            "rmse_mm": None,
            "max_err_mm": None,
            "samples_checked": 0,
            "error": "Không tìm thấy trình biên dịch g++ trên máy để kiểm chứng firmware C++.",
            "console_log": "[ERROR] g++ compiler not found.",
        }
    if not ref_frames:
        return {
            "status": "FAILED",
            "backend_used": "GCC g++ Native C++17",
            "compile_time_ms": 0.0,
            "exec_time_ms": 0.0,
            "rmse_mm": None,
            "max_err_mm": None,
            "samples_checked": 0,
            "error": "Chưa có quỹ đạo chuẩn để đối chiếu.",
            "console_log": "[ERROR] Empty reference trajectory.",
        }

    stride = max(1, len(ref_frames) // 36)
    sampled = ref_frames[::stride]
    if sampled[-1]["t"] != ref_frames[-1]["t"]:
        sampled.append(ref_frames[-1])
    ts_csv = ", ".join(f"{float(f['t']):.6f}f" for f in sampled)

    t0 = time.perf_counter()
    compile_ms = 0.0
    try:
        with tempfile.TemporaryDirectory(prefix="robocad_fw_sil_") as tmpdir:
            tmp = Path(tmpdir)
            (tmp / "robocad_mimo_controller.h").write_text(stm32_header_code, encoding="utf-8")
            main_cpp = f"""#include <cstdio>
#include "robocad_mimo_controller.h"

int main() {{
    const float ts[] = {{{ts_csv}}};
    const int M = (int)(sizeof(ts) / sizeof(ts[0]));
    float q_des[ROBOCAD_DOF];
    float dq_des[ROBOCAD_DOF];
    float ee[3];
    for (int i = 0; i < M; ++i) {{
        robocad_eval_mission(ts[i], q_des, dq_des);
        robocad_fk(q_des, ee);
        std::printf("%.6f,%.6f,%.6f,%.6f\\n", ts[i], ee[0], ee[1], ee[2]);
    }}
    return 0;
}}
"""
            (tmp / "main.cpp").write_text(main_cpp, encoding="utf-8")
            exe_path = tmp / ("fw_sil.exe" if os.name == "nt" else "fw_sil")
            env = dict(os.environ)
            env["PATH"] = f"{Path(gpp).parent}{os.pathsep}{env.get('PATH', '')}"

            tc = time.perf_counter()
            cmp_proc = subprocess.run(
                [gpp, "-O2", "-std=c++17", str(tmp / "main.cpp"), "-o", str(exe_path)],
                capture_output=True,
                text=True,
                timeout=15.0,
                env=env,
            )
            compile_ms = round((time.perf_counter() - tc) * 1000.0, 1)
            if cmp_proc.returncode != 0:
                err_txt = (cmp_proc.stderr or cmp_proc.stdout).strip()[-900:]
                return {
                    "status": "FAILED",
                    "backend_used": "GCC g++ Native C++17",
                    "compile_time_ms": compile_ms,
                    "exec_time_ms": round((time.perf_counter() - t0) * 1000.0, 1),
                    "rmse_mm": None,
                    "max_err_mm": None,
                    "samples_checked": 0,
                    "error": f"Lỗi biên dịch C++ Firmware:\n{err_txt}",
                    "console_log": f"[ERROR] Compile failed ({compile_ms:.0f} ms)",
                }

            run_proc = subprocess.run(
                [str(exe_path)],
                capture_output=True,
                text=True,
                timeout=8.0,
                env=env,
            )
            if run_proc.returncode != 0:
                raise RuntimeError((run_proc.stderr or run_proc.stdout).strip()[-600:])

            errs_mm: list[float] = []
            lines = [ln for ln in run_proc.stdout.strip().splitlines() if ln.strip()]
            for line, ref_f in zip(lines, sampled):
                parts = line.split(",")
                if len(parts) != 4:
                    continue
                cpp_ee = np.array([float(parts[1]), float(parts[2]), float(parts[3])], dtype=np.float64)
                py_ee = np.array(ref_f["ee_pos"], dtype=np.float64)
                errs_mm.append(float(np.linalg.norm(cpp_ee - py_ee) * 1000.0))

            if not errs_mm:
                raise RuntimeError("Binary C++ không xuất được dữ liệu FK.")

            rmse_mm = float(np.sqrt(np.mean(np.square(errs_mm))))
            max_err_mm = float(np.max(errs_mm))
            status = "PASSED" if max_err_mm <= 0.5 else ("WARN" if max_err_mm <= 3.0 else "FAILED")
            return {
                "status": status,
                "backend_used": "GCC g++ Native C++17 (float32)",
                "compile_time_ms": compile_ms,
                "exec_time_ms": round((time.perf_counter() - t0) * 1000.0, 1),
                "rmse_mm": round(rmse_mm, 5),
                "max_err_mm": round(max_err_mm, 5),
                "samples_checked": len(errs_mm),
                "error": None,
                "console_log": (
                    f"[FW-SIL] Compiled & ran {len(errs_mm)} 3D FK/quintic checkpoints in {compile_ms:.0f} ms.\n"
                    f"[FW-SIL] 3D End-Effector RMSE = {rmse_mm:.5f} mm | Max Err = {max_err_mm:.5f} mm"
                ),
            }
    except Exception as exc:
        return {
            "status": "FAILED",
            "backend_used": "GCC g++ Native C++17",
            "compile_time_ms": compile_ms,
            "exec_time_ms": round((time.perf_counter() - t0) * 1000.0, 1),
            "rmse_mm": None,
            "max_err_mm": None,
            "samples_checked": 0,
            "error": str(exc),
            "console_log": f"[ERROR] {exc}",
        }
