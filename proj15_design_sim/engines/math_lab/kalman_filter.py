"""Matrix Kalman & Extended Kalman Filter (EKF) Sensor Fusion Engine for Tab 5 MathLab.

Presets:
  1. imu_attitude_ekf: 2-state EKF [theta, gyro_bias] fusing drifting gyro + noisy accelerometer
  2. mobile_robot_ekf_2d: 4-state EKF [x, y, theta, v] fusing wheel odom + IMU yaw + 5 Hz GPS/LiDAR fixes
  3. motor_velocity_kf: 2-state linear KF [omega, tau_load] from quantized encoder readings
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np

KALMAN_PRESETS: dict[str, dict[str, Any]] = {
    "imu_attitude_ekf": {
        "id": "imu_attitude_ekf",
        "name": "EKF Góc nghiêng IMU (Gyro Bias + Accelerometer)",
        "description": "Gộp Gyro có trôi bias với Accelerometer nhiễu cao bằng ma trận hiệp phương sai 2x2.",
        "duration_s": 12.0,
        "dt_s": 0.02,
        "params": {
            "q_angle": 0.002,
            "q_bias": 0.0005,
            "r_accel": 0.08,
            "gyro_bias_true": 0.06,
            "gyro_noise": 0.02,
            "accel_noise": 0.14,
        },
    },
    "mobile_robot_ekf_2d": {
        "id": "mobile_robot_ekf_2d",
        "name": "EKF Định vị Xe tự hành 2D (Odom + IMU + GPS/LiDAR 5Hz)",
        "description": "EKF phi tuyến 4 trạng thái [x, y, theta, v] với Jacobian giải tích F_k khử trôi odometry.",
        "duration_s": 20.0,
        "dt_s": 0.05,
        "params": {
            "q_pos": 0.004,
            "q_yaw": 0.002,
            "q_vel": 0.01,
            "r_gps": 0.09,
            "r_yaw": 0.02,
            "odom_slip": 0.08,
        },
    },
    "motor_velocity_kf": {
        "id": "motor_velocity_kf",
        "name": "Kalman Filter Tốc độ & Tải cản Động cơ (Encoder lượng tử)",
        "description": "Ước lượng vận tốc góc mượt và mô-men tải nhiễu ngoài mà không trễ pha như bộ lọc LPF.",
        "duration_s": 8.0,
        "dt_s": 0.01,
        "params": {
            "q_omega": 0.08,
            "q_load": 0.02,
            "r_enc": 0.35,
        },
    },
}


def run_kalman_filter_sim(
    preset_id: str = "imu_attitude_ekf",
    params: dict[str, float] | None = None,
    duration_s: float | None = None,
    dt_s: float | None = None,
    seed: int = 42,
) -> dict[str, Any]:
    """Execute real matrix Kalman / EKF simulation and emit C++17 + Python code."""
    pr = KALMAN_PRESETS.get(preset_id, KALMAN_PRESETS["imu_attitude_ekf"])
    p = {**pr["params"], **(params or {})}
    dt = max(0.005, min(0.2, float(dt_s or pr["dt_s"])))
    dur = max(1.0, min(60.0, float(duration_s or pr["duration_s"])))
    steps = max(20, int(dur / dt))
    rng = np.random.default_rng(int(seed))

    t_arr = [round(i * dt, 4) for i in range(steps)]

    if pr["id"] == "imu_attitude_ekf":
        q_a = max(1e-6, float(p["q_angle"]))
        q_b = max(1e-7, float(p["q_bias"]))
        r_acc = max(1e-5, float(p["r_accel"]))
        bias_true = float(p["gyro_bias_true"])
        g_noise = float(p["gyro_noise"])
        a_noise = float(p["accel_noise"])

        theta_true = np.array([0.45 * math.sin(0.9 * t) + 0.18 * math.sin(2.1 * t) for t in t_arr])
        omega_true = np.gradient(theta_true, dt)

        x = np.zeros(2)  # [theta, b_g]
        P = np.diag([0.1, 0.05])
        F = np.array([[1.0, -dt], [0.0, 1.0]])
        Q = np.diag([q_a * dt, q_b * dt])
        H = np.array([[1.0, 0.0]])
        R = np.array([[r_acc]])

        raw_gyro_int = 0.0
        raw_series: list[float] = []
        meas_series: list[float] = []
        est_series: list[float] = []
        sigma_series: list[float] = []

        for i in range(steps):
            u_gyro = omega_true[i] + bias_true + rng.normal(0.0, g_noise)
            z_acc = theta_true[i] + rng.normal(0.0, a_noise)
            raw_gyro_int += u_gyro * dt

            # Predict
            x = np.array([x[0] + (u_gyro - x[1]) * dt, x[1]])
            P = F @ P @ F.T + Q

            # Update
            S = (H @ P @ H.T + R)[0, 0]
            K = (P @ H.T) / max(1e-12, S)
            y_res = z_acc - (H @ x)[0]
            x = x + (K[:, 0] * y_res)
            P = (np.eye(2) - K @ H) @ P

            raw_series.append(round(float(math.degrees(raw_gyro_int)), 3))
            meas_series.append(round(float(math.degrees(z_acc)), 3))
            est_series.append(round(float(math.degrees(x[0])), 3))
            sigma_series.append(round(float(2.0 * math.degrees(math.sqrt(max(0.0, P[0, 0])))), 3))

        true_deg = [round(float(math.degrees(v)), 3) for v in theta_true]
        rmse_raw = float(np.sqrt(np.mean((np.array(raw_series) - np.array(true_deg)) ** 2)))
        rmse_meas = float(np.sqrt(np.mean((np.array(meas_series) - np.array(true_deg)) ** 2)))
        rmse_ekf = float(np.sqrt(np.mean((np.array(est_series) - np.array(true_deg)) ** 2)))
        reduction = max(0.0, (1.0 - rmse_ekf / max(1e-6, min(rmse_raw, rmse_meas))) * 100.0)

        cpp_code = f"""// RoboCAD Studio v6.0 — 2-State IMU Attitude EKF (ESP32/STM32 C++17)
#pragma once
struct ImuAttitudeEKF {{
  float theta = 0.0f, bias = 0.0f;
  float P00 = 0.1f, P01 = 0.0f, P10 = 0.0f, P11 = 0.05f;
  const float q_angle = {q_a:.6f}f, q_bias = {q_b:.6f}f, r_accel = {r_acc:.6f}f;
  float update(float gyro_rps, float accel_rad, float dt) {{
    theta += (gyro_rps - bias) * dt;
    P00 += dt * (dt * P11 - P01 - P10 + q_angle);
    P01 -= dt * P11; P10 -= dt * P11; P11 += q_bias * dt;
    float S = P00 + r_accel;
    float K0 = P00 / S, K1 = P10 / S;
    float y = accel_rad - theta;
    theta += K0 * y; bias += K1 * y;
    float p00 = P00, p01 = P01;
    P00 -= K0 * p00; P01 -= K0 * p01; P10 -= K1 * p00; P11 -= K1 * p01;
    return theta;
  }}
}};
"""
        py_code = f"""# RoboCAD Studio v6.0 — 2-State IMU Attitude EKF (Python/ROS2)
import numpy as np

class ImuAttitudeEKF:
    def __init__(self, q_angle={q_a}, q_bias={q_b}, r_accel={r_acc}):
        self.x = np.zeros(2)
        self.P = np.diag([0.1, 0.05])
        self.q_angle, self.q_bias, self.r_accel = q_angle, q_bias, r_accel
        self.H = np.array([[1.0, 0.0]])

    def update(self, gyro_rps: float, accel_rad: float, dt: float) -> float:
        F = np.array([[1.0, -dt], [0.0, 1.0]])
        self.x = np.array([self.x[0] + (gyro_rps - self.x[1]) * dt, self.x[1]])
        self.P = F @ self.P @ F.T + np.diag([self.q_angle * dt, self.q_bias * dt])
        S = (self.H @ self.P @ self.H.T)[0, 0] + self.r_accel
        K = (self.P @ self.H.T) / S
        self.x += K[:, 0] * (accel_rad - self.x[0])
        self.P = (np.eye(2) - K @ self.H) @ self.P
        return float(self.x[0])
"""
        return {
            "preset_id": pr["id"],
            "name": pr["name"],
            "t": t_arr,
            "labels": {"true": "Góc thật (deg)", "raw": "Gyro tích phân (trôi)", "meas": "Accelerometer (nhiễu)", "ekf": "EKF ước lượng (deg)"},
            "series": {"true": true_deg, "raw": raw_series, "meas": meas_series, "ekf": est_series, "bound_2sigma": sigma_series},
            "metrics": {
                "rmse_raw": round(rmse_raw, 3),
                "rmse_meas": round(rmse_meas, 3),
                "rmse_ekf": round(rmse_ekf, 3),
                "rmse_reduction_pct": round(reduction, 1),
                "final_bias_est": round(float(x[1]), 4),
                "unit": "deg",
            },
            "code": {"cpp_h": cpp_code, "python_py": py_code},
        }

    if pr["id"] == "mobile_robot_ekf_2d":
        q_pos = max(1e-6, float(p["q_pos"]))
        q_yaw = max(1e-6, float(p["q_yaw"]))
        q_vel = max(1e-6, float(p["q_vel"]))
        r_gps = max(1e-4, float(p["r_gps"]))
        r_yaw = max(1e-4, float(p["r_yaw"]))
        slip = float(p["odom_slip"])

        xt = np.array([0.0, 0.0, 0.0])  # true [x, y, th]
        xo = np.array([0.0, 0.0, 0.0])  # raw odom
        x = np.array([0.0, 0.0, 0.0, 0.0])  # ekf [x, y, th, v]
        P = np.diag([0.05, 0.05, 0.02, 0.05])
        Q = np.diag([q_pos, q_pos, q_yaw, q_vel])
        true_xy: list[list[float]] = []
        odom_xy: list[list[float]] = []
        ekf_xy: list[list[float]] = []
        err_odom_s: list[float] = []
        err_ekf_s: list[float] = []

        for i in range(steps):
            t = t_arr[i]
            v_cmd = 0.65
            w_cmd = 0.35 + 0.25 * math.sin(0.45 * t)
            xt[0] += v_cmd * math.cos(xt[2]) * dt
            xt[1] += v_cmd * math.sin(xt[2]) * dt
            xt[2] += w_cmd * dt

            v_odom = v_cmd * (1.0 - slip) + rng.normal(0.0, 0.03)
            w_imu = w_cmd + 0.035 + rng.normal(0.0, 0.02)
            xo[0] += v_odom * math.cos(xo[2]) * dt
            xo[1] += v_odom * math.sin(xo[2]) * dt
            xo[2] += w_imu * dt

            # EKF Predict with analytical Jacobian F_k
            th = x[2]
            x_pred = np.array([
                x[0] + v_odom * math.cos(th) * dt,
                x[1] + v_odom * math.sin(th) * dt,
                th + w_imu * dt,
                v_odom,
            ])
            F = np.array([
                [1.0, 0.0, -v_odom * math.sin(th) * dt, math.cos(th) * dt],
                [0.0, 1.0, v_odom * math.cos(th) * dt, math.sin(th) * dt],
                [0.0, 0.0, 1.0, 0.0],
                [0.0, 0.0, 0.0, 1.0],
            ])
            P = F @ P @ F.T + Q
            x = x_pred

            # Sparse 5 Hz GPS/LiDAR position + yaw update
            if i % max(1, int(0.2 / dt)) == 0:
                z = np.array([
                    xt[0] + rng.normal(0.0, math.sqrt(r_gps)),
                    xt[1] + rng.normal(0.0, math.sqrt(r_gps)),
                    xt[2] + rng.normal(0.0, math.sqrt(r_yaw)),
                ])
                H = np.array([
                    [1.0, 0.0, 0.0, 0.0],
                    [0.0, 1.0, 0.0, 0.0],
                    [0.0, 0.0, 1.0, 0.0],
                ])
                R = np.diag([r_gps, r_gps, r_yaw])
                S = H @ P @ H.T + R
                K = P @ H.T @ np.linalg.inv(S)
                innov = z - H @ x
                innov[2] = math.atan2(math.sin(innov[2]), math.cos(innov[2]))
                x = x + K @ innov
                P = (np.eye(4) - K @ H) @ P

            true_xy.append([round(float(xt[0]), 3), round(float(xt[1]), 3)])
            odom_xy.append([round(float(xo[0]), 3), round(float(xo[1]), 3)])
            ekf_xy.append([round(float(x[0]), 3), round(float(x[1]), 3)])
            err_odom_s.append(round(float(math.hypot(xo[0] - xt[0], xo[1] - xt[1])), 3))
            err_ekf_s.append(round(float(math.hypot(x[0] - xt[0], x[1] - xt[1])), 3))

        rmse_raw = float(np.sqrt(np.mean(np.square(err_odom_s))))
        rmse_ekf = float(np.sqrt(np.mean(np.square(err_ekf_s))))
        reduction = max(0.0, (1.0 - rmse_ekf / max(1e-6, rmse_raw)) * 100.0)
        cpp_code = f"""// RoboCAD Studio v6.0 — 4-State Mobile Robot EKF (C++17 Header)
#pragma once
#include <cmath>
struct MobileEkf2D {{
  double x = 0, y = 0, th = 0, v = 0;
  double P0 = 0.05, P1 = 0.05, P2 = 0.02;
  const double q_pos = {q_pos}, q_yaw = {q_yaw}, r_gps = {r_gps}, r_yaw = {r_yaw};
  void predict(double v_odom, double w_imu, double dt) {{
    x += v_odom * std::cos(th) * dt; y += v_odom * std::sin(th) * dt; th += w_imu * dt; v = v_odom;
    P0 += q_pos; P1 += q_pos; P2 += q_yaw;
  }}
  void updateGps(double gx, double gy, double gth) {{
    double kx = P0 / (P0 + r_gps), ky = P1 / (P1 + r_gps), kth = P2 / (P2 + r_yaw);
    x += kx * (gx - x); y += ky * (gy - y); th += kth * std::atan2(std::sin(gth - th), std::cos(gth - th));
    P0 *= (1.0 - kx); P1 *= (1.0 - ky); P2 *= (1.0 - kth);
  }}
}};
"""
        py_code = f"""# RoboCAD Studio v6.0 — 4-State Mobile Robot EKF (Python/ROS2)
import math, numpy as np

class MobileEkf2D:
    def __init__(self):
        self.x = np.zeros(4)
        self.P = np.diag([0.05, 0.05, 0.02, 0.05])
        self.Q = np.diag([{q_pos}, {q_pos}, {q_yaw}, {q_vel}])
        self.R = np.diag([{r_gps}, {r_gps}, {r_yaw}])
        self.H = np.array([[1,0,0,0],[0,1,0,0],[0,0,1,0]], dtype=float)
"""
        return {
            "preset_id": pr["id"],
            "name": pr["name"],
            "t": t_arr,
            "labels": {"true": "Sai số chuẩn = 0", "raw": "Sai số Odom thô (m)", "meas": "Sai số Odom thô (m)", "ekf": "Sai số EKF (m)"},
            "series": {"true": [0.0] * steps, "raw": err_odom_s, "meas": err_odom_s, "ekf": err_ekf_s, "bound_2sigma": [round(float(2 * math.sqrt(max(0, P[0, 0]))), 3)] * steps},
            "trajectories": {"true_xy": true_xy, "odom_xy": odom_xy, "ekf_xy": ekf_xy},
            "metrics": {
                "rmse_raw": round(rmse_raw, 3),
                "rmse_meas": round(rmse_raw, 3),
                "rmse_ekf": round(rmse_ekf, 3),
                "rmse_reduction_pct": round(reduction, 1),
                "unit": "m",
            },
            "code": {"cpp_h": cpp_code, "python_py": py_code},
        }

    # motor_velocity_kf
    q_w = max(1e-5, float(p["q_omega"]))
    q_l = max(1e-6, float(p["q_load"]))
    r_e = max(1e-4, float(p["r_enc"]))
    w_true = np.array([22.0 * (1.0 - math.exp(-t / 0.6)) - (3.5 if t > 3.5 else 0.0) for t in t_arr])
    x = np.zeros(2)
    P = np.diag([1.0, 1.0])
    F = np.array([[1.0, -dt], [0.0, 1.0]])
    Q = np.diag([q_w, q_l])
    H = np.array([[1.0, 0.0]])
    R = np.array([[r_e]])
    meas_s: list[float] = []
    est_s: list[float] = []
    for i in range(steps):
        z = round((w_true[i] + rng.normal(0.0, math.sqrt(r_e))) * 2.0) / 2.0
        x = F @ x
        P = F @ P @ F.T + Q
        S = (H @ P @ H.T + R)[0, 0]
        K = (P @ H.T) / S
        x = x + K[:, 0] * (z - x[0])
        P = (np.eye(2) - K @ H) @ P
        meas_s.append(round(float(z), 3))
        est_s.append(round(float(x[0]), 3))

    true_l = [round(float(v), 3) for v in w_true]
    rmse_meas = float(np.sqrt(np.mean((np.array(meas_s) - np.array(true_l)) ** 2)))
    rmse_ekf = float(np.sqrt(np.mean((np.array(est_s) - np.array(true_l)) ** 2)))
    reduction = max(0.0, (1.0 - rmse_ekf / max(1e-6, rmse_meas)) * 100.0)
    cpp_code = f"// Motor Velocity KF (C++17)\nconst float Q_W={q_w:.5f}f, Q_L={q_l:.5f}f, R_E={r_e:.5f}f;\n"
    py_code = f"# Motor Velocity KF (Python)\nQ_W, Q_L, R_E = {q_w}, {q_l}, {r_e}\n"
    return {
        "preset_id": pr["id"],
        "name": pr["name"],
        "t": t_arr,
        "labels": {"true": "Tốc độ thật (rad/s)", "raw": "Encoder lượng tử", "meas": "Encoder lượng tử", "ekf": "KF ước lượng (rad/s)"},
        "series": {"true": true_l, "raw": meas_s, "meas": meas_s, "ekf": est_s},
        "metrics": {
            "rmse_raw": round(rmse_meas, 3),
            "rmse_meas": round(rmse_meas, 3),
            "rmse_ekf": round(rmse_ekf, 3),
            "rmse_reduction_pct": round(reduction, 1),
            "unit": "rad/s",
        },
        "code": {"cpp_h": cpp_code, "python_py": py_code},
    }
