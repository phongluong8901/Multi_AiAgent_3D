"""Real-to-Sim Calibration Engine.

Ingests real-world scale mass (grams) and/or measured incline slip angle (degrees)
to automatically calibrate material mass factors and sliding friction in
`library/materials/3d_print_profiles.json`.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any


def calibrate_material_profile(
    materials_path: Path,
    material_id: str,
    simulated_mass_g: float | None = None,
    measured_mass_g: float | None = None,
    measured_slip_angle_deg: float | None = None,
    measured_friction_mu: float | None = None,
) -> dict[str, Any]:
    """Update a material's calibration_mass_factor and/or friction_sliding on disk."""
    materials = json.loads(materials_path.read_text(encoding="utf-8"))
    if material_id not in materials:
        raise KeyError(f"Unknown material_id: {material_id}")

    mat = materials[material_id]
    old_mass_factor = float(mat.get("calibration_mass_factor", 1.0))
    old_friction = float(mat.get("friction_sliding", 0.35))

    new_mass_factor = old_mass_factor
    if simulated_mass_g and measured_mass_g and simulated_mass_g > 0.1 and measured_mass_g > 0.1:
        ratio = measured_mass_g / simulated_mass_g
        new_mass_factor = round(max(0.5, min(1.8, old_mass_factor * ratio)), 4)
        mat["calibration_mass_factor"] = new_mass_factor

    new_friction = old_friction
    if measured_friction_mu is not None and measured_friction_mu > 0.01:
        new_friction = round(max(0.05, min(1.5, float(measured_friction_mu))), 4)
        mat["friction_sliding"] = new_friction
    elif measured_slip_angle_deg is not None and 1.0 <= measured_slip_angle_deg <= 65.0:
        new_friction = round(math.tan(math.radians(float(measured_slip_angle_deg))), 4)
        mat["friction_sliding"] = new_friction

    materials[material_id] = mat
    materials_path.write_text(json.dumps(materials, indent=2), encoding="utf-8")

    return {
        "material_id": material_id,
        "previous": {
            "calibration_mass_factor": old_mass_factor,
            "friction_sliding": old_friction,
        },
        "updated": {
            "calibration_mass_factor": new_mass_factor,
            "friction_sliding": new_friction,
        },
        "profile": mat,
    }


def compare_hil_experimental_log(
    sim_result: dict[str, Any] | None,
    csv_text: str,
) -> dict[str, Any]:
    """Compare real hardware CSV telemetry (t_s, speed_mps/vel, current_a) against MuJoCo sim output."""
    import csv
    import io

    raw = (csv_text or "").strip()
    if not raw:
        raise ValueError("Dữ liệu log thực nghiệm CSV trống.")

    reader = csv.DictReader(io.StringIO(raw))
    rows: list[tuple[float, float | None, float | None]] = []
    for row in reader:
        norm = {str(k).strip().lower(): str(v).strip() for k, v in row.items() if k is not None}
        t_str = norm.get("t_s") or norm.get("t") or norm.get("time") or ""
        if not t_str:
            continue
        try:
            t_val = float(t_str)
        except ValueError:
            continue
        vel_str = norm.get("speed_mps") or norm.get("vel") or norm.get("dq_real") or ""
        cur_str = norm.get("current_a") or norm.get("current") or norm.get("i_a") or ""
        vel_val = float(vel_str) if vel_str else None
        cur_val = float(cur_str) if cur_str else None
        rows.append((t_val, vel_val, cur_val))

    if len(rows) < 3:
        raise ValueError("Cần ít nhất 3 dòng dữ liệu CSV hợp lệ (cột t_s, speed_mps, current_a).")

    ts = (sim_result or {}).get("time_series")
    t_sim: list[float] = []
    i_sim: list[float] = []
    v_sim: list[float] = []
    if isinstance(ts, list) and len(ts) >= 2:
        t_sim = [float(pt.get("t", pt.get("t_s", 0.0))) for pt in ts if isinstance(pt, dict)]
        i_sim = [float(pt.get("current_a", 0.0)) for pt in ts if isinstance(pt, dict)]
        v_sim = [float(pt.get("avg_rpm", pt.get("speed_mps", 0.0))) for pt in ts if isinstance(pt, dict)]
    elif isinstance(ts, dict):
        t_sim = [float(x) for x in (ts.get("t") or [])]
        i_sim = [float(x) for x in (ts.get("current_a") or [])]
        v_sim = [float(x) for x in (ts.get("avg_rpm") or [])]

    if len(t_sim) < 2:
        t_sim = [r[0] for r in rows]
        i_sim = [r[2] if r[2] is not None else 0.0 for r in rows]
        v_sim = [r[1] if r[1] is not None else 0.0 for r in rows]

    def _interp(x: float, xs: list[float], ys: list[float]) -> float:
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        for k in range(len(xs) - 1):
            if xs[k] <= x <= xs[k + 1]:
                span = max(1e-9, xs[k + 1] - xs[k])
                a = (x - xs[k]) / span
                return ys[k] * (1.0 - a) + ys[k + 1] * a
        return ys[-1]

    cur_errs: list[float] = []
    vel_errs: list[float] = []
    cur_real_list: list[float] = []
    cur_sim_list: list[float] = []
    for t_r, v_r, i_r in rows:
        if i_r is not None and i_sim:
            s_i = _interp(t_r, t_sim, i_sim)
            cur_errs.append(i_r - s_i)
            cur_real_list.append(i_r)
            cur_sim_list.append(s_i)
        if v_r is not None and v_sim:
            s_v = _interp(t_r, t_sim, v_sim)
            vel_errs.append(v_r - s_v)

    rmse_current = math.sqrt(sum(e * e for e in cur_errs) / max(1, len(cur_errs))) if cur_errs else 0.0
    rmse_vel = math.sqrt(sum(e * e for e in vel_errs) / max(1, len(vel_errs))) if vel_errs else 0.0

    avg_real_i = sum(cur_real_list) / max(1, len(cur_real_list)) if cur_real_list else 1.0
    avg_sim_i = sum(cur_sim_list) / max(1, len(cur_sim_list)) if cur_sim_list else 1.0
    ratio_i = avg_real_i / max(0.05, avg_sim_i)
    rec_friction = round(max(0.5, min(1.8, ratio_i)), 3)
    rec_torque = round(max(0.6, min(1.6, 1.0 / max(0.6, ratio_i))), 3)

    corr_r = 0.0
    if len(cur_real_list) >= 3:
        mr = sum(cur_real_list) / len(cur_real_list)
        ms = sum(cur_sim_list) / len(cur_sim_list)
        num = sum((a - mr) * (b - ms) for a, b in zip(cur_real_list, cur_sim_list))
        den = math.sqrt(sum((a - mr) ** 2 for a in cur_real_list) * sum((b - ms) ** 2 for b in cur_sim_list))
        corr_r = round(num / den, 3) if den > 1e-9 else 1.0 if rmse_current < 0.05 else 0.0

    return {
        "samples_compared": len(rows),
        "rmse_current_a": round(rmse_current, 4),
        "rmse_vel": round(rmse_vel, 4),
        "correlation_r": corr_r,
        "recommended_calibration": {
            "friction_scale": rec_friction,
            "torque_scale": rec_torque,
            "damping_scale": round(max(0.6, min(1.8, 0.5 + 0.5 * rec_friction)), 3),
        },
        "verdict": (
            "KHỚP TỐT (Sim-to-Real gap nhỏ)"
            if rmse_current < 0.25
            else "LỆCH TRUNG BÌNH — nên áp dụng hệ số hiệu chỉnh ma sát/mô-men đề xuất."
            if rmse_current < 0.8
            else "LỆCH LỚN — kiểm tra lại khối lượng, ma sát ổ trục và hệ số tổn hao thực tế."
        ),
    }
