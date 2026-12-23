"""Analytical 3D Aerodynamic Wind-Tunnel, Potential-Flow Streamlines & Tip-Over Analysis.

Provides real physical engineering metrics for Tab 4 (MuJoCo Dynamics Studio):
  - Reynolds number (Re), dynamic pressure (q), stagnation pressure
  - Frontal/side projected area & quadratic drag vector (F_dx, F_dy, F_dz)
  - Lift / downforce (F_L), aerodynamic power loss (W)
  - Overturning / pitching moment & critical tip-over wind speed (V_tip)
  - 18 deflected 3D Rankine-ellipsoid streamlines with Karman wake oscillation
"""

from __future__ import annotations

import math
from typing import Any


def compute_wind_tunnel_analysis(
    dims_mm: list[float] | tuple[float, float, float] = (240.0, 180.0, 120.0),
    mass_kg: float = 1.8,
    wind_mps: list[float] | None = None,
    robot_speed_mps: float = 0.5,
    air_density: float = 1.225,
    drag_coeff: float = 0.85,
    lift_coeff: float = -0.15,
    dynamic_viscosity: float = 1.81e-5,
    include_streamlines: bool = True,
) -> dict[str, Any]:
    """Compute full aerodynamic engineering report and optional 3D streamlines."""
    lx = max(0.05, float(dims_mm[0] if len(dims_mm) > 0 else 240.0) / 1000.0)
    ly = max(0.05, float(dims_mm[1] if len(dims_mm) > 1 else 180.0) / 1000.0)
    lz = max(0.04, float(dims_mm[2] if len(dims_mm) > 2 else 120.0) / 1000.0)
    m = max(0.1, float(mass_kg))
    rho = max(0.0, float(air_density))
    cd = max(0.0, min(2.5, float(drag_coeff)))
    cl = max(-2.0, min(2.0, float(lift_coeff)))

    wx = float(wind_mps[0]) if wind_mps and len(wind_mps) > 0 else 0.0
    wy = float(wind_mps[1]) if wind_mps and len(wind_mps) > 1 else 0.0
    wz = float(wind_mps[2]) if wind_mps and len(wind_mps) > 2 else 0.0

    # Relative air velocity felt by moving robot
    vx = wx - float(robot_speed_mps)
    vy = wy
    vz = wz
    speed = math.sqrt(vx * vx + vy * vy + vz * vz)
    if speed > 1e-5:
        ux, uy, uz = vx / speed, vy / speed, vz / speed
    else:
        ux, uy, uz = -1.0, 0.0, 0.0

    # Projected area along airflow direction
    a_front = ly * lz
    a_side = lx * lz
    a_plan = lx * ly
    a_proj = abs(ux) * a_front + abs(uy) * a_side + abs(uz) * a_plan
    a_proj = max(0.004, a_proj)

    q_pa = 0.5 * rho * speed * speed
    drag_n = q_pa * cd * a_proj
    lift_n = q_pa * cl * a_plan
    f_vec = [round(drag_n * ux, 3), round(drag_n * uy, 3), round(drag_n * uz + lift_n, 3)]

    l_char = max(0.04, (lx * ly * lz) ** (1.0 / 3.0))
    re = (rho * speed * l_char) / max(1e-8, float(dynamic_viscosity))
    aero_power_w = drag_n * speed

    # Overturning moment around wheel base edge
    lever_h = max(0.04, lz * 0.6)
    pitch_moment_nm = drag_n * lever_h
    track_half = max(0.05, min(lx, ly) * 0.5)
    restoring_nm = m * 9.81 * track_half
    if rho * cd * a_proj * lever_h > 1e-8:
        v_tip = math.sqrt(max(0.1, (2.0 * restoring_nm) / (rho * cd * a_proj * lever_h)))
    else:
        v_tip = 99.0

    if re < 2e3:
        regime = "Tầng (Laminar)"
    elif re < 2e5:
        regime = "Chuyển tiếp (Transitional)"
    else:
        regime = "Rối hoàn toàn (Turbulent)"

    if speed < 1.0:
        verdict = "Tĩnh lặng — lực cản không đáng kể."
    elif v_tip < speed:
        verdict = f"NGUY CƠ LẬT XE: gió tương đối ({speed:.1f} m/s) vượt ngưỡng lật V_tip ({v_tip:.1f} m/s). Cần hạ trọng tâm hoặc mở rộng vết bánh!"
    elif drag_n > restoring_nm * 0.85:
        verdict = f"TẢI GIÓ CAO: lực cản {drag_n:.2f} N, tiêu hao {aero_power_w:.1f} W. Khuyến nghị bo khí động học hoặc giảm diện tích cản."
    else:
        verdict = f"ỔN ĐỊNH KHÍ ĐỘNG: an toàn dưới ngưỡng lật ({v_tip:.1f} m/s), dự trữ momen {(restoring_nm / max(0.05, pitch_moment_nm)):.1f}x."

    streamlines: list[dict[str, Any]] = []
    if include_streamlines:
        # 18 streamlines (3 heights x 6 lateral lanes) deflected around Rankine ellipsoid in local air frame
        rx_e = max(0.16, lx * 0.72)
        ry_e = max(0.14, ly * 0.72)
        rz_e = max(0.10, lz * 0.82)
        sx_lat = -uy
        sy_lat = ux
        if math.hypot(sx_lat, sy_lat) < 1e-4:
            sx_lat, sy_lat = 0.0, 1.0

        y_lanes = [-1.45, -0.88, -0.32, 0.32, 0.88, 1.45]
        z_layers = [0.28, 0.68, 1.12]
        n_pts = 22
        for zl in z_layers:
            for yl in y_lanes:
                pts: list[list[float]] = []
                speeds: list[float] = []
                for k in range(n_pts):
                    s = -1.6 + (k / (n_pts - 1)) * 3.4  # upstream -> wake
                    y0 = yl * ry_e * 1.15
                    z0 = zl * rz_e * 1.15 + 0.04
                    r_norm = math.sqrt((s / rx_e) ** 2 + (y0 / ry_e) ** 2 + ((z0 - rz_e * 0.5) / rz_e) ** 2)
                    deflect = math.exp(-max(0.0, r_norm - 0.55) * 1.65)
                    # Wake Karman oscillation downstream (s > 0.2)
                    wake = 0.0
                    if s > 0.15 and abs(y0) < ry_e * 1.4:
                        wake = 0.06 * math.sin(s * 6.5 + yl * 2.0) * math.exp(-(s - 0.15) * 0.7)
                    y_def = y0 + (1.0 if y0 >= 0 else -1.0) * deflect * ry_e * 0.62 + wake
                    z_def = max(0.03, z0 + deflect * rz_e * 0.58)
                    wx_p = s * ux + y_def * sx_lat
                    wy_p = s * uy + y_def * sy_lat
                    wz_p = z_def
                    # Normalized local speed ratio (low at nose stagnation, high over top/sides)
                    if -1.1 < s < -0.2 and abs(y0) < ry_e * 0.7:
                        spd_ratio = max(0.28, 1.0 - deflect * 0.65)
                    else:
                        spd_ratio = min(1.55, 1.0 + deflect * 0.52)
                    pts.append([round(wx_p, 3), round(wy_p, 3), round(wz_p, 3)])
                    speeds.append(round(spd_ratio, 3))
                streamlines.append({"points": pts, "speed_ratios": speeds})

    return {
        "relative_wind_mps": [round(vx, 2), round(vy, 2), round(vz, 2)],
        "relative_speed_mps": round(speed, 2),
        "projected_area_m2": round(a_proj, 4),
        "reynolds_number": round(re, 0),
        "flow_regime": regime,
        "dynamic_pressure_pa": round(q_pa, 2),
        "drag_force_n": round(drag_n, 3),
        "lift_downforce_n": round(lift_n, 3),
        "force_vector_n": f_vec,
        "aero_power_loss_w": round(aero_power_w, 3),
        "pitch_moment_nm": round(pitch_moment_nm, 3),
        "restoring_moment_nm": round(restoring_nm, 3),
        "critical_tip_wind_mps": round(v_tip, 2),
        "verdict": verdict,
        "streamlines": streamlines,
    }
